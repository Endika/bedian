import type { Material } from '../../domain/board/GridMap';
import type { DrawContext, Paint } from './drawContext';
import { blot, channelsOf, type MakeSurface, sequence, wrapped } from './tileKit';

/** The pixels of the tile of every material: two cells at the 32 px a cell the textures are drawn at. */
const TILE = 64;

/** The colours a material is painted with: its ground, a lighter and a darker shade of it, and the colour of its details. */
export type Tones = { base: string; light: string; dark: string; accent: string };

const DAY: Readonly<Record<Material, Tones>> = {
  stone: { base: '#9a968c', light: '#b9b5aa', dark: '#6f6b63', accent: '#54514a' },
  cobble: { base: '#8d8579', light: '#aaa297', dark: '#5e584f', accent: '#46413a' },
  dirt: { base: '#8a6a45', light: '#a98760', dark: '#5f4529', accent: '#46321d' },
  grass: { base: '#6a9a4a', light: '#8dbb62', dark: '#3f6b2c', accent: '#2e5120' },
  sand: { base: '#dcc58d', light: '#ebdaa8', dark: '#b99d63', accent: '#a08650' },
  wood: { base: '#a2713f', light: '#bd8b55', dark: '#70481f', accent: '#523416' },
  carpet: { base: '#8e2f3a', light: '#b04654', dark: '#5e1822', accent: '#d9b45a' },
  cave: { base: '#6b6159', light: '#877c72', dark: '#453e38', accent: '#2f2a26' },
  mud: { base: '#6a4f35', light: '#85694a', dark: '#43301d', accent: '#a58a66' },
  ice: { base: '#b9dfea', light: '#e4f5fa', dark: '#7fb3c6', accent: '#ffffff' },
  snow: { base: '#eef2f5', light: '#ffffff', dark: '#c3cfd9', accent: '#9fb3c4' },
  shallow: { base: '#7fc0c8', light: '#a9dde0', dark: '#4f9aa8', accent: '#e8f6f2' },
  deep: { base: '#2d5f86', light: '#437ca6', dark: '#17385a', accent: '#9cc9e6' },
  lava: { base: '#8a2a0c', light: '#e8591a', dark: '#3a0e05', accent: '#ffc65a' },
};

/** How much of its brightness a material keeps by night; what glows or shines keeps more. */
const NIGHT_KEEP: Readonly<Partial<Record<Material, number>>> = { lava: 0.85, ice: 0.65 };
const NIGHT_DEFAULT = 0.55;

/** The colour scaled towards black: `keep` 1 is the colour itself. */
function dimmed(hex: string, keep: number): string {
  return `#${channelsOf(hex)
    .map((value) =>
      Math.round(value * keep)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

export function tonesOf(material: Material, night: boolean): Tones {
  const day = DAY[material];
  if (!night) return day;
  const keep = NIGHT_KEEP[material] ?? NIGHT_DEFAULT;
  return {
    base: dimmed(day.base, keep),
    light: dimmed(day.light, keep),
    dark: dimmed(day.dark, keep),
    accent: dimmed(day.accent, keep),
  };
}

type Next = () => number;
type Painter = (ctx: DrawContext, tones: Tones, next: Next) => void;

function ground(ctx: DrawContext, colour: string) {
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, TILE, TILE);
}

function blots(
  ctx: DrawContext,
  next: Next,
  colour: string,
  count: number,
  [least, most]: readonly [number, number],
  alpha: number,
) {
  ctx.fillStyle = colour;
  for (let n = 0; n < count; n++) {
    ctx.globalAlpha = alpha * (0.5 + next() * 0.5);
    blot(ctx, TILE, next() * TILE, next() * TILE, least + next() * (most - least));
  }
  ctx.globalAlpha = 1;
}

function specks(
  ctx: DrawContext,
  next: Next,
  colours: readonly string[],
  count: number,
  alpha: number,
) {
  ctx.globalAlpha = alpha;
  for (let n = 0; n < count; n++) {
    ctx.fillStyle = colours[n % colours.length] as string;
    ctx.fillRect(Math.floor(next() * TILE), Math.floor(next() * TILE), 1, 1);
  }
  ctx.globalAlpha = 1;
}

/** Short wavy lines, each repeated across the borders of the tile. */
function ripples(
  ctx: DrawContext,
  next: Next,
  colour: string,
  count: number,
  reach: readonly [number, number],
  alpha: number,
) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (let n = 0; n < count; n++) {
    const x = next() * TILE;
    const y = next() * TILE;
    const half = reach[0] + next() * (reach[1] - reach[0]);
    wrapped(TILE, (dx, dy) => {
      ctx.moveTo(x + dx - half, y + dy);
      ctx.quadraticCurveTo(x + dx, y + dy - 3, x + dx + half, y + dy);
    });
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Lines that wander, each a few segments long and repeated across the borders of the tile. */
function cracks(
  ctx: DrawContext,
  next: Next,
  colour: string,
  count: number,
  width: number,
  alpha: number,
) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (let n = 0; n < count; n++) {
    const steps = [0, 1, 2].map(() => [(next() - 0.5) * 18, (next() - 0.5) * 18] as const);
    const x = next() * TILE;
    const y = next() * TILE;
    wrapped(TILE, (dx, dy) => {
      let px = x + dx;
      let py = y + dy;
      ctx.moveTo(px, py);
      for (const [sx, sy] of steps) {
        px += sx;
        py += sy;
        ctx.lineTo(px, py);
      }
    });
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

const paintStone: Painter = (ctx, tones, next) => {
  ground(ctx, tones.base);
  blots(ctx, next, tones.dark, 12, [8, 20], 0.22);
  blots(ctx, next, tones.light, 12, [6, 16], 0.22);
  cracks(ctx, next, tones.accent, 3, 1, 0.35);
  specks(ctx, next, [tones.dark, tones.light], 160, 0.35);
};

const COBBLE = 16;

const paintCobble: Painter = (ctx, tones, next) => {
  ground(ctx, tones.accent);
  const rows = TILE / COBBLE;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < rows; column++) {
      const x = column * COBBLE + (row % 2) * (COBBLE / 2);
      const y = row * COBBLE;
      const jitter = () => (next() - 0.5) * 3;
      const corners = [
        [x + 1.5, y + 1.5],
        [x + COBBLE - 1.5, y + 1.5],
        [x + COBBLE - 1.5, y + COBBLE - 1.5],
        [x + 1.5, y + COBBLE - 1.5],
      ].map(([cx, cy]) => [(cx as number) + jitter(), (cy as number) + jitter()] as const);
      const shade = next();
      wrapped(TILE, (dx, dy) => {
        ctx.beginPath();
        corners.forEach(([cx, cy], at) => {
          if (at === 0) ctx.moveTo(cx + dx, cy + dy);
          else ctx.lineTo(cx + dx, cy + dy);
        });
        ctx.closePath();
        ctx.fillStyle = tones.base;
        ctx.globalAlpha = 1;
        ctx.fill();
        ctx.fillStyle = shade < 0.5 ? tones.light : tones.dark;
        ctx.globalAlpha = 0.15 + shade * 0.3;
        ctx.fill();
      });
    }
  }
  ctx.globalAlpha = 1;
};

const paintDirt: Painter = (ctx, tones, next) => {
  ground(ctx, tones.base);
  blots(ctx, next, tones.dark, 14, [6, 16], 0.25);
  blots(ctx, next, tones.light, 10, [5, 12], 0.2);
  specks(ctx, next, [tones.dark, tones.light, tones.accent], 260, 0.45);
  blots(ctx, next, tones.light, 6, [1, 2.2], 0.6);
};

const paintGrass: Painter = (ctx, tones, next) => {
  ground(ctx, tones.base);
  blots(ctx, next, tones.dark, 12, [8, 18], 0.25);
  blots(ctx, next, tones.light, 12, [6, 14], 0.2);
  ctx.lineWidth = 1;
  const shades = [tones.dark, tones.light, tones.accent];
  for (let n = 0; n < 130; n++) {
    const x = next() * TILE;
    const y = next() * TILE;
    const lean = (next() - 0.5) * 4;
    const height = 3 + next() * 3;
    ctx.strokeStyle = shades[n % shades.length] as string;
    ctx.globalAlpha = 0.35 + next() * 0.3;
    ctx.beginPath();
    wrapped(TILE, (dx, dy) => {
      ctx.moveTo(x + dx, y + dy);
      ctx.lineTo(x + dx + lean, y + dy - height);
    });
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
};

const paintSand: Painter = (ctx, tones, next) => {
  ground(ctx, tones.base);
  blots(ctx, next, tones.light, 12, [8, 20], 0.25);
  blots(ctx, next, tones.dark, 8, [8, 18], 0.12);
  ripples(ctx, next, tones.dark, 6, [8, 14], 0.3);
  specks(ctx, next, [tones.dark, tones.light, tones.accent], 320, 0.4);
};

const PLANK = 16;

const paintWood: Painter = (ctx, tones, next) => {
  ground(ctx, tones.dark);
  for (let y = 0; y < TILE; y += PLANK) {
    const shade = next();
    ctx.fillStyle = tones.base;
    ctx.globalAlpha = 1;
    ctx.fillRect(0, y + 1, TILE, PLANK - 1);
    ctx.fillStyle = shade < 0.5 ? tones.light : tones.dark;
    ctx.globalAlpha = 0.1 + shade * 0.3;
    ctx.fillRect(0, y + 1, TILE, PLANK - 1);
    ctx.strokeStyle = tones.accent;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    for (let line = 0; line < 3; line++) {
      const row = y + 3 + line * 5 + next() * 2;
      ctx.moveTo(0, row);
      ctx.quadraticCurveTo(TILE / 2, row + (next() - 0.5) * 3, TILE, row);
    }
    ctx.stroke();
    const joint = Math.floor(next() * TILE);
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = tones.dark;
    ctx.fillRect(joint, y + 1, 1, PLANK - 1);
    ctx.fillStyle = tones.accent;
    ctx.fillRect((joint + 3) % TILE, y + 3, 1, 1);
    ctx.fillRect((joint + 3) % TILE, y + PLANK - 3, 1, 1);
  }
  ctx.globalAlpha = 1;
};

const paintCarpet: Painter = (ctx, tones) => {
  ground(ctx, tones.base);
  ctx.strokeStyle = tones.dark;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.14;
  ctx.beginPath();
  for (let at = 0; at < TILE; at += 2) {
    ctx.moveTo(0, at + 0.5);
    ctx.lineTo(TILE, at + 0.5);
    ctx.moveTo(at + 0.5, 0);
    ctx.lineTo(at + 0.5, TILE);
  }
  ctx.stroke();
  ctx.strokeStyle = tones.accent;
  ctx.fillStyle = tones.accent;
  ctx.lineWidth = 2;
  for (const [x, y, reach] of [
    [TILE / 2, TILE / 2, 14],
    [0, 0, 8],
  ] as const) {
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    wrapped(TILE, (dx, dy) => {
      ctx.moveTo(x + dx, y + dy - reach);
      ctx.lineTo(x + dx + reach, y + dy);
      ctx.lineTo(x + dx, y + dy + reach);
      ctx.lineTo(x + dx - reach, y + dy);
      ctx.closePath();
    });
    ctx.stroke();
    ctx.globalAlpha = 0.3;
    blot(ctx, TILE, x, y, reach / 3);
  }
  ctx.globalAlpha = 1;
};

const paintCave: Painter = (ctx, tones, next) => {
  ground(ctx, tones.base);
  blots(ctx, next, tones.dark, 14, [10, 26], 0.28);
  blots(ctx, next, tones.light, 8, [6, 14], 0.16);
  cracks(ctx, next, tones.accent, 6, 1, 0.5);
  specks(ctx, next, [tones.dark, tones.light], 140, 0.35);
};

const paintMud: Painter = (ctx, tones, next) => {
  ground(ctx, tones.base);
  blots(ctx, next, tones.dark, 14, [8, 18], 0.3);
  blots(ctx, next, tones.light, 8, [5, 12], 0.18);
  blots(ctx, next, tones.accent, 8, [1.2, 3.5], 0.3);
  specks(ctx, next, [tones.dark, tones.accent], 120, 0.35);
};

const paintIce: Painter = (ctx, tones, next) => {
  ground(ctx, tones.base);
  blots(ctx, next, tones.light, 12, [8, 20], 0.35);
  blots(ctx, next, tones.dark, 8, [8, 16], 0.22);
  ctx.strokeStyle = tones.accent;
  for (let n = 0; n < 7; n++) {
    const x = next() * TILE;
    const y = next() * TILE;
    const reach = 8 + next() * 10;
    ctx.lineWidth = 1 + Math.floor(next() * 2);
    ctx.globalAlpha = 0.25 + next() * 0.25;
    ctx.beginPath();
    wrapped(TILE, (dx, dy) => {
      ctx.moveTo(x + dx - reach, y + dy + reach);
      ctx.lineTo(x + dx + reach, y + dy - reach);
    });
    ctx.stroke();
  }
  cracks(ctx, next, tones.accent, 3, 1, 0.55);
};

const paintSnow: Painter = (ctx, tones, next) => {
  ground(ctx, tones.base);
  blots(ctx, next, tones.dark, 12, [8, 18], 0.3);
  blots(ctx, next, tones.light, 10, [6, 14], 0.5);
  specks(ctx, next, [tones.light], 90, 0.9);
  specks(ctx, next, [tones.accent], 60, 0.3);
};

const paintShallow: Painter = (ctx, tones, next) => {
  ground(ctx, tones.base);
  blots(ctx, next, tones.dark, 10, [10, 20], 0.18);
  blots(ctx, next, tones.light, 8, [6, 14], 0.2);
  ripples(ctx, next, tones.accent, 9, [6, 12], 0.5);
  specks(ctx, next, [tones.dark], 80, 0.15);
};

const paintDeep: Painter = (ctx, tones, next) => {
  ground(ctx, tones.base);
  blots(ctx, next, tones.dark, 12, [12, 24], 0.3);
  blots(ctx, next, tones.light, 6, [8, 16], 0.15);
  ripples(ctx, next, tones.accent, 6, [6, 12], 0.28);
};

const paintLava: Painter = (ctx, tones, next) => {
  ground(ctx, tones.base);
  blots(ctx, next, tones.dark, 10, [8, 18], 0.5);
  blots(ctx, next, tones.light, 12, [6, 16], 0.38);
  cracks(ctx, next, tones.light, 8, 3, 0.85);
  cracks(ctx, next, tones.accent, 8, 1, 0.8);
  blots(ctx, next, tones.accent, 6, [1.5, 3.5], 0.5);
};

const PAINTERS: Readonly<Record<Material, Painter>> = {
  stone: paintStone,
  cobble: paintCobble,
  dirt: paintDirt,
  grass: paintGrass,
  sand: paintSand,
  wood: paintWood,
  carpet: paintCarpet,
  cave: paintCave,
  mud: paintMud,
  ice: paintIce,
  snow: paintSnow,
  shallow: paintShallow,
  deep: paintDeep,
  lava: paintLava,
};

/** The seed of each material's tile, apart from the ones the terrain textures use. */
const SEED_OF: Readonly<Record<Material, number>> = Object.fromEntries(
  (Object.keys(PAINTERS) as Material[]).map((material, at) => [material, 101 + at]),
) as Record<Material, number>;

/** A swatch of a material for the palette of the editor: its three shades, as CSS. */
export function swatchOf(material: Material): string {
  const { light, base, dark } = DAY[material];
  return `linear-gradient(135deg, ${light}, ${base} 55%, ${dark})`;
}

export type Floor = {
  /** What fills a cell of the material: its tile as a repeating pattern, or its plain colour when the browser cannot make one. */
  paint(material: Material): Paint;
  /** The plain colour of the material, which the soft edges between materials are made of. */
  tint(material: Material): string;
};

/**
 * The fills of the materials, made the first time each is asked for and kept: a map that uses three
 * materials paints three tiles, and a tile is the same on every load.
 */
export function makeFloor(target: DrawContext, make: MakeSurface, night: boolean): Floor {
  const made = new Map<Material, Paint>();
  return {
    paint(material) {
      const kept = made.get(material);
      if (kept !== undefined) return kept;
      const tones = tonesOf(material, night);
      const surface = make(TILE, TILE);
      if (surface) PAINTERS[material](surface.ctx, tones, sequence(SEED_OF[material]));
      const paint = (surface && target.createPattern(surface.canvas, 'repeat')) ?? tones.base;
      made.set(material, paint);
      return paint;
    },
    tint: (material) => tonesOf(material, night).base,
  };
}

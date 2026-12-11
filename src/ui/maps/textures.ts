import type { DrawContext, Palette, Textures } from './drawMap';
import { isDark } from './palette';

/** A small offscreen canvas and its context; null when the browser cannot make one. */
export type Surface = { canvas: CanvasImageSource; ctx: DrawContext };
export type MakeSurface = (width: number, height: number) => Surface | null;

const FULL = Math.PI * 2;

/** A fixed sequence of numbers from 0 to 1, so that the textures are the same on every load. */
function sequence(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** A soft blot repeated across the borders of the tile, so the tile repeats without a seam. */
function blot(ctx: DrawContext, size: number, x: number, y: number, radius: number) {
  ctx.beginPath();
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      ctx.moveTo(x + dx + radius, y + dy);
      ctx.arc(x + dx, y + dy, radius, 0, FULL);
    }
  }
  ctx.fill();
}

type Painter = (ctx: DrawContext, size: number, palette: Palette, next: () => number) => void;

/** Calls `draw` at the point and at its copies across each border of the tile, so the tile repeats without a seam. */
function wrapped(size: number, draw: (dx: number, dy: number) => void) {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) draw(dx, dy);
  }
}

/** Parchment: a fine grain and short fibres, dark and light, faint enough to read as paper and not as dirt. */
const paintParchment: Painter = (ctx, size, palette, next) => {
  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, 0, size, size);
  ctx.lineWidth = 0.75;
  for (let n = 0; n < 110; n++) {
    const x = next() * size;
    const y = next() * size;
    const angle = next() * Math.PI;
    const reach = 3 + next() * 7;
    const bend = (next() - 0.5) * 3;
    const dx = Math.cos(angle) * reach;
    const dy = Math.sin(angle) * reach;
    ctx.strokeStyle = n % 4 === 0 ? palette.groundLight : palette.groundDark;
    ctx.globalAlpha = 0.05 + next() * 0.05;
    ctx.beginPath();
    wrapped(size, (ox, oy) => {
      ctx.moveTo(x + ox - dx, y + oy - dy);
      ctx.quadraticCurveTo(x + ox + bend, y + oy - bend, x + ox + dx, y + oy + dy);
    });
    ctx.stroke();
  }
  ctx.globalAlpha = 0.12;
  for (let n = 0; n < 220; n++) {
    ctx.fillStyle = n % 3 === 0 ? palette.groundLight : palette.groundDark;
    ctx.fillRect(Math.floor(next() * size), Math.floor(next() * size), 1, 1);
  }
  ctx.globalAlpha = 1;
};

/** The texture is drawn at this many pixels a cell, so that each flagstone is one cell of the grid. */
const STONE = 32;
const JOINT = 1.5;
const JITTER = 1.2;

/**
 * Flagstones: one stone a cell, each a little lighter or darker than the next, set in dark joints with
 * corners that are not quite square, and a few pits on its face.
 */
const paintFlagstones: Painter = (ctx, size, palette, next) => {
  ctx.fillStyle = palette.groundDark;
  ctx.fillRect(0, 0, size, size);
  const corner = (x: number, y: number): [number, number] => [
    x + (next() - 0.5) * JITTER * 2,
    y + (next() - 0.5) * JITTER * 2,
  ];
  for (let y = 0; y < size; y += STONE) {
    for (let x = 0; x < size; x += STONE) {
      const near = JOINT;
      const far = STONE - JOINT;
      ctx.beginPath();
      ctx.moveTo(...corner(x + near, y + near));
      ctx.lineTo(...corner(x + far, y + near));
      ctx.lineTo(...corner(x + far, y + far));
      ctx.lineTo(...corner(x + near, y + far));
      ctx.closePath();
      ctx.fillStyle = palette.ground;
      ctx.globalAlpha = 1;
      ctx.fill();
      ctx.fillStyle = next() < 0.5 ? palette.groundLight : palette.groundDark;
      ctx.globalAlpha = 0.15 + next() * 0.45;
      ctx.fill();
      ctx.fillStyle = palette.groundDark;
      ctx.globalAlpha = 0.5;
      for (let pit = 0; pit < 3; pit++) {
        ctx.fillRect(
          Math.floor(x + 4 + next() * (STONE - 8)),
          Math.floor(y + 4 + next() * (STONE - 8)),
          1,
          1,
        );
      }
    }
  }
  ctx.globalAlpha = 1;
};

/** Parchment by day; flagstones by night, on warm charcoal. */
const paintGround: Painter = (ctx, size, palette, next) =>
  isDark(palette.ground)
    ? paintFlagstones(ctx, size, palette, next)
    : paintParchment(ctx, size, palette, next);

/** Rubble: scattered stones, each with a lit side. */
const paintRubble: Painter = (ctx, size, palette, next) => {
  ctx.fillStyle = palette.difficult;
  ctx.fillRect(0, 0, size, size);
  for (let n = 0; n < 14; n++) {
    const x = next() * size;
    const y = next() * size;
    const r = 1.5 + next() * 2.5;
    ctx.fillStyle = palette.difficultDetail;
    ctx.globalAlpha = 0.45;
    blot(ctx, size, x, y, r);
    ctx.fillStyle = palette.groundLight;
    ctx.globalAlpha = 0.35;
    blot(ctx, size, x - r * 0.3, y - r * 0.3, r * 0.45);
  }
  ctx.globalAlpha = 1;
};

/** Water: deep patches under a few bright ripples. */
const paintWater: Painter = (ctx, size, palette, next) => {
  ctx.fillStyle = palette.water;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = palette.waterDeep;
  for (let n = 0; n < 10; n++) {
    ctx.globalAlpha = 0.12 + next() * 0.12;
    blot(ctx, size, next() * size, next() * size, 10 + next() * 16);
  }
  ctx.strokeStyle = palette.groundLight;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  for (let n = 0; n < 7; n++) {
    const x = next() * size;
    const y = next() * size;
    const reach = 6 + next() * 8;
    ctx.moveTo(x - reach, y);
    ctx.quadraticCurveTo(x, y - 3, x + reach, y);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
};

/** Bare rock: dark, blotched, with cracks. */
const paintRock: Painter = (ctx, size, palette, next) => {
  ctx.fillStyle = palette.impassable;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = palette.wallCase;
  for (let n = 0; n < 12; n++) {
    ctx.globalAlpha = 0.08 + next() * 0.1;
    blot(ctx, size, next() * size, next() * size, 6 + next() * 14);
  }
  ctx.strokeStyle = palette.wallCase;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let n = 0; n < 6; n++) {
    let x = next() * size;
    let y = next() * size;
    ctx.moveTo(x, y);
    for (let step = 0; step < 3; step++) {
      x += (next() - 0.5) * 16;
      y += (next() - 0.5) * 16;
      ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
};

const TILES: readonly [keyof Textures, number, Painter, keyof Palette][] = [
  ['ground', 128, paintGround, 'ground'],
  ['difficult', 64, paintRubble, 'difficult'],
  ['water', 64, paintWater, 'water'],
  ['impassable', 64, paintRock, 'impassable'],
];

/**
 * The fills of the map, made once per theme: each is a small tile painted with a fixed sequence of blots
 * and grains and repeated as a pattern, so no image is downloaded and a frame costs one fill per terrain.
 * Without an offscreen canvas or a pattern, the plain colour stands in.
 */
export function makeTextures(target: DrawContext, make: MakeSurface, palette: Palette): Textures {
  const textures = {} as Textures;
  TILES.forEach(([name, size, paint, fallback], at) => {
    const surface = make(size, size);
    if (surface) paint(surface.ctx, size, palette, sequence(at + 7));
    textures[name] =
      (surface && target.createPattern(surface.canvas, 'repeat')) ?? palette[fallback];
  });
  return textures;
}

/** An offscreen canvas of the page, or null when it has no 2D context. */
export const browserSurface: MakeSurface = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d') as DrawContext | null;
  return ctx ? { canvas, ctx } : null;
};

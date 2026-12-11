import type { DrawContext, Palette, Textures } from './drawMap';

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

/** Parchment by day, slate by night: the ground mottled light and dark, with a fine grain. */
const paintGround: Painter = (ctx, size, palette, next) => {
  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, 0, size, size);
  for (let n = 0; n < 36; n++) {
    ctx.fillStyle = n % 2 === 0 ? palette.groundLight : palette.groundDark;
    ctx.globalAlpha = 0.02 + next() * 0.025;
    const x = next() * size;
    const y = next() * size;
    const r = 8 + next() * 22;
    // Three nested discs, so that each stain fades out instead of ending in a hard rim.
    for (const share of [1, 0.7, 0.4]) blot(ctx, size, x, y, r * share);
  }
  ctx.globalAlpha = 0.22;
  for (let n = 0; n < 260; n++) {
    ctx.fillStyle = n % 3 === 0 ? palette.groundLight : palette.groundDark;
    ctx.fillRect(Math.floor(next() * size), Math.floor(next() * size), 1, 1);
  }
  ctx.globalAlpha = 1;
};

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

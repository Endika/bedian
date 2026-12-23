import type { DrawContext, Paint } from './drawContext';

/** A small offscreen canvas and its context; null when the browser cannot make one. */
export type Surface = { canvas: CanvasImageSource; ctx: DrawContext };
export type MakeSurface = (width: number, height: number) => Surface | null;

const FULL = Math.PI * 2;

/** A fixed sequence of numbers from 0 to 1, so that the textures are the same on every load. */
export function sequence(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** A soft blot repeated across the borders of the tile, so the tile repeats without a seam. */
export function blot(ctx: DrawContext, size: number, x: number, y: number, radius: number) {
  ctx.beginPath();
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      ctx.moveTo(x + dx + radius, y + dy);
      ctx.arc(x + dx, y + dy, radius, 0, FULL);
    }
  }
  ctx.fill();
}

/** Calls `draw` at the point and at its copies across each border of the tile, so the tile repeats without a seam. */
export function wrapped(size: number, draw: (dx: number, dy: number) => void) {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) draw(dx, dy);
  }
}

/** A fill scaled with the zoom, over a path in map pixels divided by the scale. */
export function fillScaled(
  ctx: DrawContext,
  paint: Paint,
  scale: number,
  path: (ctx: DrawContext, k: number) => void,
) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = paint;
  ctx.beginPath();
  path(ctx, 1 / scale);
  ctx.fill();
  ctx.restore();
}

/** The red, green and blue of a colour written as `#rrggbb` or as `rgb(…)`, each from 0 to 255. */
export function channelsOf(colour: string): number[] {
  if (colour.startsWith('#')) {
    return [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16));
  }
  return (colour.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
}

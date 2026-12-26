import type { DrawContext, Paint } from './drawContext';

export type Surface = { canvas: CanvasImageSource; ctx: DrawContext };
export type MakeSurface = (width: number, height: number) => Surface | null;

const FULL = Math.PI * 2;

/** In [0, 1]; fixed, so textures are the same on every load. */
export function sequence(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Wraps across the tile borders, so there is no seam. */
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

/** Also draws the copies across each border, so there is no seam. */
export function wrapped(size: number, draw: (dx: number, dy: number) => void) {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) draw(dx, dy);
  }
}

/** The path is in map pixels divided by the scale. */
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

/** Accepts `#rrggbb` or `rgb(…)`. */
export function channelsOf(colour: string): number[] {
  if (colour.startsWith('#')) {
    return [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16));
  }
  return (colour.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
}

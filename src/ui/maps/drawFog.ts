import type { FogShade } from '../../application/board/table/fogShade';
import type { DrawContext, Palette } from './drawContext';
import { type CellRect, cellRects } from './glowReach';

/** Pixels per cell, enough for a second smoothing to round the corners. */
export const SOFT_SCALE = 4;

/** Out of 255: keeps remembered cells darker than those in sight. */
const DARK_MEMORY_ALPHA = 120;

/** With `cell` 1 it is the mask that `softenFog` stretches. */
export function paintFog(
  ctx: DrawContext,
  shade: FogShade,
  palette: Palette,
  cell: number,
  dark = false,
) {
  ctx.save();
  ctx.fillStyle = palette.fog;
  shade.alpha.forEach((alpha, index) => {
    if (alpha === 0) return;
    ctx.globalAlpha = (dark && shade.memory[index] === 1 ? DARK_MEMORY_ALPHA : alpha) / 255;
    ctx.fillRect((index % shade.width) * cell, Math.floor(index / shade.width) * cell, cell, cell);
  });
  ctx.restore();
}

/** Smoothing turns the hard edge of a covered cell into a gradient one cell wide. */
export function softenFog(soft: DrawContext, mask: CanvasImageSource, shade: FogShade) {
  soft.save();
  soft.imageSmoothingQuality = 'high';
  soft.clearRect(0, 0, shade.width * SOFT_SCALE, shade.height * SOFT_SCALE);
  soft.drawImage(mask, 0, 0, shade.width * SOFT_SCALE, shade.height * SOFT_SCALE);
  soft.restore();
}

/** The map's top left corner is the origin. */
export function drawSoftFog(
  ctx: DrawContext,
  soft: CanvasImageSource,
  shade: FogShade,
  cellPx: number,
) {
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(soft, 0, 0, shade.width * cellPx, shade.height * cellPx);
  ctx.restore();
}

export function hiddenRects(shade: FogShade): CellRect[] {
  return cellRects(
    Uint8Array.from(shade.alpha, (alpha) => (alpha === 255 ? 1 : 0)),
    shade.width,
  );
}

/** So the soft gradient stays on the seen side and nothing of a hidden cell shows through. */
export function drawHardFog(
  ctx: DrawContext,
  rects: readonly CellRect[],
  palette: Palette,
  cellPx: number,
) {
  ctx.save();
  ctx.fillStyle = palette.fog;
  ctx.globalAlpha = 1;
  for (const { x, y, width, height } of rects) {
    ctx.fillRect(x * cellPx, y * cellPx, width * cellPx, height * cellPx);
  }
  ctx.restore();
}

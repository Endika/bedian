import type { FogShade } from '../../application/board/table/fogShade';
import type { DrawContext, Palette } from './drawContext';
import { type CellRect, cellRects } from './glowReach';

/** Pixels per cell of the softened fog: enough for the second smoothing to round the corners of the first. */
export const SOFT_SCALE = 4;

/** By night the remembered is veiled this much (of 255), so that it stays darker than what is in sight and the lines of the memory carry it. */
const DARK_MEMORY_ALPHA = 120;

/**
 * Paints the fog one square per cell, `cell` pixels a side, each as strong as the shade says (by night,
 * the remembered as `DARK_MEMORY_ALPHA`). Cells in the clear are left alone. With `cell` of 1 it is the
 * mask that `softenFog` stretches.
 */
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

/**
 * Stretches the one-pixel-a-cell mask to `SOFT_SCALE` pixels a cell with smoothing on: the edge between
 * a covered cell and a clear one becomes a gradient as wide as a cell instead of a step.
 */
export function softenFog(soft: DrawContext, mask: CanvasImageSource, shade: FogShade) {
  soft.save();
  soft.imageSmoothingQuality = 'high';
  soft.clearRect(0, 0, shade.width * SOFT_SCALE, shade.height * SOFT_SCALE);
  soft.drawImage(mask, 0, 0, shade.width * SOFT_SCALE, shade.height * SOFT_SCALE);
  soft.restore();
}

/** Lays the softened fog over the map, whose top left corner is the origin and whose cells are `cellPx` wide. */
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

/** The unexplored cells, which the fog covers in full, as blocks of cells. */
export function hiddenRects(shade: FogShade): CellRect[] {
  return cellRects(
    Uint8Array.from(shade.alpha, (alpha) => (alpha === 255 ? 1 : 0)),
    shade.width,
  );
}

/**
 * Repaints the unexplored as solid squares over the softened fog, so that its gradient, which runs from
 * the middle of a cell to the middle of the next, stays on the seen side and nothing of the hidden
 * cell, nor of the walls beyond it, shows through.
 */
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

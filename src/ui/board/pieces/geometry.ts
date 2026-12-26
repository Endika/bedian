import type { View } from '../../../application/board/editor/viewport';
import type { Cell } from '../../../domain/board/edges';

/** A square of the board, in cells. */
export type Mark = { x: number; y: number; size: number };

/** `x` and `y` in cells, the result in screen pixels. */
export const place = (view: View, x: number, y: number) => ({
  x: x * view.cellPx + view.x,
  y: y * view.cellPx + view.y,
});

export const footprint = (view: View, at: Cell, size: number) => ({
  ...place(view, at.x, at.y),
  width: size * view.cellPx,
  height: size * view.cellPx,
});

/** `gap` in pixels. */
export const grown = (view: View, at: Cell, size: number, gap: number) => {
  const box = footprint(view, at, size);
  return {
    x: box.x - gap,
    y: box.y - gap,
    width: box.width + 2 * gap,
    height: box.height + 2 * gap,
  };
};

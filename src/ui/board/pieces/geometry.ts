import type { View } from '../../../application/board/editor/viewport';
import type { Cell } from '../../../domain/board/edges';

/** A square of the board, as a token stands on it. */
export type Mark = { x: number; y: number; size: number };

/** The screen point of a map point given in cells. */
export const place = (view: View, x: number, y: number) => ({
  x: x * view.cellPx + view.x,
  y: y * view.cellPx + view.y,
});

/** The square of the screen that a token takes. */
export const footprint = (view: View, at: Cell, size: number) => ({
  ...place(view, at.x, at.y),
  width: size * view.cellPx,
  height: size * view.cellPx,
});

/** The footprint of a token, grown by `gap` pixels on every side. */
export const grown = (view: View, at: Cell, size: number, gap: number) => {
  const box = footprint(view, at, size);
  return {
    x: box.x - gap,
    y: box.y - gap,
    width: box.width + 2 * gap,
    height: box.height + 2 * gap,
  };
};

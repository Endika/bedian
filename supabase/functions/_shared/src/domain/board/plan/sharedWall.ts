// Generated from src/domain/board/plan/sharedWall.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../edges.ts';

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * The cells on either side of the wall two rectangles share, as pairs (a cell of `a`, the cell of
 * `b` beside it), from the top or the left. Empty when they do not touch along a side.
 */
export function sharedWall(a: Rect, b: Rect): { a: Cell; b: Cell }[] {
  const top = Math.max(a.y, b.y);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const cells: { a: Cell; b: Cell }[] = [];
  const beside = a.x + a.width === b.x ? 1 : b.x + b.width === a.x ? -1 : 0;
  if (beside !== 0) {
    for (let y = top; y < bottom; y++) {
      cells.push({
        a: { x: beside === 1 ? b.x - 1 : a.x, y },
        b: { x: beside === 1 ? b.x : a.x - 1, y },
      });
    }
  }
  const below = a.y + a.height === b.y ? 1 : b.y + b.height === a.y ? -1 : 0;
  if (below !== 0) {
    for (let x = left; x < right; x++) {
      cells.push({
        a: { x, y: below === 1 ? b.y - 1 : a.y },
        b: { x, y: below === 1 ? b.y : a.y - 1 },
      });
    }
  }
  return cells;
}

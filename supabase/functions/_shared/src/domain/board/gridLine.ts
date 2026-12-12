// Generated from src/domain/board/gridLine.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';

/**
 * Every cell the segment between the centres of two cells touches, from `from` to `to`. A segment
 * that passes exactly through a corner touches both cells beside it, so the cells form a 4-connected
 * set (a list where each cell is a neighbour, corners included, of the one before). Only integers are compared, so it is exact: the same
 * cells in either direction, and the same line for the same cells.
 */
export function gridLine(from: Cell, to: Cell): Cell[] {
  const stepX = Math.sign(to.x - from.x);
  const stepY = Math.sign(to.y - from.y);
  const columns = Math.abs(to.x - from.x);
  const rows = Math.abs(to.y - from.y);
  const cells: Cell[] = [{ x: from.x, y: from.y }];
  let { x, y } = from;
  let crossedX = 0;
  let crossedY = 0;
  while (crossedX < columns || crossedY < rows) {
    const side = (1 + 2 * crossedX) * rows - (1 + 2 * crossedY) * columns;
    if (side === 0) cells.push({ x: x + stepX, y }, { x, y: y + stepY });
    if (side <= 0) {
      x += stepX;
      crossedX++;
    }
    if (side >= 0) {
      y += stepY;
      crossedY++;
    }
    cells.push({ x, y });
  }
  return cells;
}

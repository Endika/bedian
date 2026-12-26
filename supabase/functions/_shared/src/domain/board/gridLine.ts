// Generated from src/domain/board/gridLine.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';

/**
 * A line through a corner touches both cells beside it, so there are no gaps. Exact integer maths:
 * the same cells in either direction.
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

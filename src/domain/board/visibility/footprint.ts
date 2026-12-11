import type { Cell } from '../edges';
import type { MapToken } from '../GridMap';

/** Every cell a token covers, row by row. */
export function footprintCells(token: MapToken): Cell[] {
  const cells: Cell[] = [];
  for (let y = token.y; y < token.y + token.size; y++) {
    for (let x = token.x; x < token.x + token.size; x++) cells.push({ x, y });
  }
  return cells;
}

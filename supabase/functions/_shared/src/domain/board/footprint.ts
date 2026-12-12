// Generated from src/domain/board/footprint.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import type { GridMap, MapToken } from './GridMap.ts';

/** Whether a square of `size` cells with its top left cell at `at` lies wholly inside the map. */
export const fitsAt = (map: GridMap, size: number, at: Cell): boolean =>
  Number.isInteger(at.x) &&
  Number.isInteger(at.y) &&
  at.x >= 0 &&
  at.y >= 0 &&
  at.x + size <= map.width &&
  at.y + size <= map.height;

/** Every cell a token covers, row by row. */
export function footprintCells(token: Pick<MapToken, 'x' | 'y' | 'size'>): Cell[] {
  const cells: Cell[] = [];
  for (let y = token.y; y < token.y + token.size; y++) {
    for (let x = token.x; x < token.x + token.size; x++) cells.push({ x, y });
  }
  return cells;
}

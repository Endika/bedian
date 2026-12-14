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

export type PlaceRefusal = 'out_of_bounds' | 'occupied';

/**
 * Why a token of `size` cannot stand with its top left cell on `at`, or null when it can: it does not
 * lie wholly inside the map, or it would cover a cell of another token. The ground is not judged:
 * whoever places a token may put it on any terrain.
 */
export function refusalToPlace(
  map: GridMap,
  others: readonly Pick<MapToken, 'x' | 'y' | 'size'>[],
  size: number,
  at: Cell,
): PlaceRefusal | null {
  if (!fitsAt(map, size, at)) return 'out_of_bounds';
  const wanted = new Set(footprintCells({ x: at.x, y: at.y, size }).map(({ x, y }) => `${x},${y}`));
  const taken = others.some((other) =>
    footprintCells(other).some(({ x, y }) => wanted.has(`${x},${y}`)),
  );
  return taken ? 'occupied' : null;
}

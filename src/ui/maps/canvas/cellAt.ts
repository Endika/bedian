import type { Point } from '../../../application/board/editor/snapToEdge';
import type { Cell } from '../../../domain/board/edges';
import type { GridMap } from '../../../domain/board/GridMap';

/** The cell under a point in map pixels, if it is on the map. */
export function cellAt(map: GridMap, at: Point, cellPx: number): Cell | null {
  const x = Math.floor(at.x / cellPx);
  const y = Math.floor(at.y / cellPx);
  return x < 0 || y < 0 || x >= map.width || y >= map.height ? null : { x, y };
}

/** The id of the topmost zone under a point in map pixels, if any. */
export function zoneAt(map: GridMap, at: Point, cellPx: number): string | null {
  const cell = cellAt(map, at, cellPx);
  if (!cell) return null;
  const index = cell.y * map.width + cell.x;
  const under = map.zones.filter((zone) => zone.cells.includes(index));
  return under.at(-1)?.id ?? null;
}

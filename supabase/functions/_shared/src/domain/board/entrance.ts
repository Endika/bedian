// Generated from src/domain/board/entrance.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import type { GridMap } from './GridMap.ts';

const middleOf = (cells: readonly Cell[]): Cell => ({
  x: cells.reduce((sum, { x }) => sum + x, 0) / cells.length,
  y: cells.reduce((sum, { y }) => sum + y, 0) / cells.length,
});

/**
 * Where a party comes into a map it has not been on: in its first area, which is the room a drawn map is entered by, at
 * the middle of the side farthest from the rest of the areas. A map that is one single area is entered by an end of its
 * longer side. Null when the map has no areas, which is how a map painted by hand may be.
 */
export function entranceOf(map: Pick<GridMap, 'width' | 'zones'>): Cell | null {
  const [first, ...others] = map.zones
    .filter(({ kind, cells }) => kind === 'area' && cells.length > 0)
    .map(({ cells }) =>
      cells.map((cell) => ({ x: cell % map.width, y: Math.floor(cell / map.width) })),
    );
  if (!first) return null;
  const columns = first.map(({ x }) => x);
  const rows = first.map(({ y }) => y);
  const [left, right] = [Math.min(...columns), Math.max(...columns)];
  const [top, bottom] = [Math.min(...rows), Math.max(...rows)];
  const [x, y] = [Math.floor((left + right) / 2), Math.floor((top + bottom) / 2)];
  const rest = middleOf(others.length > 0 ? others.flat() : first);
  const away = (cell: Cell): number => (cell.x - rest.x) ** 2 + (cell.y - rest.y) ** 2;
  return [
    { x: left, y },
    { x: right, y },
    { x, y: top },
  ].reduce((best, side) => (away(side) > away(best) ? side : best), { x, y: bottom });
}

// Generated from src/domain/board/copyCells.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import { refusalToPlace } from './footprint.ts';
import type { GridMap, MapToken } from './GridMap.ts';

type Occupant = Pick<MapToken, 'x' | 'y' | 'size'>;

const chebyshev = (dx: number, dy: number): number => Math.max(Math.abs(dx), Math.abs(dy));
const distanceSquared = (dx: number, dy: number): number => dx * dx + dy * dy;

/** Every cell of the map, the ring around `origin` nearest first and in it the nearest, then from the top left. */
function cellsNear(map: GridMap, origin: Cell): Cell[] {
  const cells = Array.from({ length: map.width * map.height }, (_, i) => ({
    x: i % map.width,
    y: Math.floor(i / map.width),
  }));
  const from = ({ x, y }: Cell) => ({ dx: x - origin.x, dy: y - origin.y });
  return cells.sort((a, b) => {
    const [near, far] = [from(a), from(b)];
    return (
      chebyshev(near.dx, near.dy) - chebyshev(far.dx, far.dy) ||
      distanceSquared(near.dx, near.dy) - distanceSquared(far.dx, far.dy)
    );
  });
}

/**
 * The top left cells of `count` squares of `size` cells that lie wholly on the map and on no token,
 * nor on one another, as near to `origin` as they can be; null when the map has not that much room.
 */
export function freeCellsAround(
  map: GridMap,
  others: readonly Occupant[],
  size: number,
  origin: Cell,
  count: number,
): Cell[] | null {
  const chosen: Cell[] = [];
  for (const cell of cellsNear(map, origin)) {
    if (chosen.length === count) break;
    const taken = [...others, ...chosen.map((at) => ({ ...at, size }))];
    if (refusalToPlace(map, taken, size, cell) === null) chosen.push(cell);
  }
  return chosen.length === count ? chosen : null;
}

// Generated from src/domain/board/copyCells.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import { refusalToPlace } from './footprint.ts';
import type { GridMap, MapToken } from './GridMap.ts';

type Occupant = Pick<MapToken, 'x' | 'y' | 'size'>;

const distanceSquared = (dx: number, dy: number): number => dx * dx + dy * dy;

/** The offsets at the same distance in squares from a cell, nearest first and then from the top left. */
function ring(distance: number): Cell[] {
  const offsets: Cell[] = [];
  for (let dy = -distance; dy <= distance; dy++) {
    for (let dx = -distance; dx <= distance; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) === distance) offsets.push({ x: dx, y: dy });
    }
  }
  return offsets.sort(
    (a, b) => distanceSquared(a.x, a.y) - distanceSquared(b.x, b.y) || a.y - b.y || a.x - b.x,
  );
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
  const reach = Math.max(map.width, map.height);
  for (let distance = 1; distance <= reach && chosen.length < count; distance++) {
    for (const offset of ring(distance)) {
      const cell = { x: origin.x + offset.x, y: origin.y + offset.y };
      const taken = [...others, ...chosen.map((at) => ({ ...at, size }))];
      if (chosen.length < count && refusalToPlace(map, taken, size, cell) === null) {
        chosen.push(cell);
      }
    }
  }
  return chosen.length === count ? chosen : null;
}

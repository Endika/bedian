import type { MovementPolicy } from '../mechanics/MovementPolicy';
import type { Cell } from './edges';
import { findPath, type Route } from './findPath';
import type { GridMap, MapToken } from './GridMap';
import type { MoveContext } from './moveStep';
import type { Box } from './props';

/** Every top left cell where `token` would touch `target` without covering it, diagonals included, row by row. */
export function cellsBeside(token: Pick<MapToken, 'size'>, target: Box): Cell[] {
  const cells: Cell[] = [];
  for (let y = target.y - token.size; y <= target.y + target.height; y++) {
    for (let x = target.x - token.size; x <= target.x + target.width; x++) {
      const covers =
        x < target.x + target.width &&
        x + token.size > target.x &&
        y < target.y + target.height &&
        y + token.size > target.y;
      if (!covers) cells.push({ x, y });
    }
  }
  return cells;
}

/**
 * The cheapest legal route for `token` to stop beside `target`, with the cell it ends on, or null when
 * no cell beside it can be reached. A token already beside the target gets an empty route. Cells
 * of equal cost go to the first in `cellsBeside`, the lowest row and then the lowest column, so the
 * same input always gives the same cell.
 */
export function findPathNear(
  map: GridMap,
  token: MapToken,
  target: Box,
  policy: MovementPolicy,
  context: MoveContext,
): (Route & { at: Cell }) | null {
  let best: (Route & { at: Cell }) | null = null;
  for (const at of cellsBeside(token, target)) {
    const route = findPath(map, token, at, policy, context);
    if (route === null) continue;
    if (best === null || route.cost < best.cost) best = { ...route, at };
  }
  return best;
}

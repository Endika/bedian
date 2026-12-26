// Generated from src/domain/board/findPathNear.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { MovementPolicy } from '../mechanics/MovementPolicy.ts';
import type { Cell } from './edges.ts';
import { findPath, type Route } from './findPath.ts';
import type { GridMap, MapToken } from './GridMap.ts';
import type { MoveContext } from './moveStep.ts';
import type { Box } from './props.ts';

/** Row by row: `findPathNear` breaks ties by this order. */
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
 * A token already beside the target gets an empty route. Cells of equal cost go to the first in
 * `cellsBeside`.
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

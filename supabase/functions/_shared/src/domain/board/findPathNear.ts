// Generated from src/domain/board/findPathNear.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { MovementPolicy } from '../mechanics/MovementPolicy.ts';
import type { Cell } from './edges.ts';
import { findPath, type Route } from './findPath.ts';
import { footprintCells } from './footprint.ts';
import type { GridMap, MapToken } from './GridMap.ts';
import type { MoveContext } from './moveStep.ts';
import { type Box, boxCells } from './props.ts';
import { buildOpacity, type Opacity, SIGHT_SCALE } from './visibility/opacity.ts';
import { shadowcast } from './visibility/shadowcast.ts';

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

/** `behind` a wall or a shut door that stands between them. */
export type RouteNear = Route & { at: Cell; behind: boolean };

/** Whether some cell of the token, standing there, sees some cell of the target. */
function inTheOpen(opacity: Opacity, width: number, stand: Cell[], target: Box): boolean {
  const seenFrom = stand.map((cell) => shadowcast(opacity, cell));
  return boxCells(target).some(({ x, y }) => seenFrom.some((seen) => seen[y * width + x] === 1));
}

/**
 * A token already beside the target gets an empty route. Behind a wall or a shut door is beside it
 * only when nowhere else can be reached. Cells of equal cost go to the first in `cellsBeside`.
 */
export function findPathNear(
  map: GridMap,
  token: MapToken,
  target: Box,
  policy: MovementPolicy,
  context: MoveContext,
): RouteNear | null {
  const routes = cellsBeside(token, target)
    .flatMap((at) => {
      const route = findPath(map, token, at, policy, context);
      return route === null ? [] : [{ ...route, at }];
    })
    .sort((one, other) => one.cost - other.cost);
  const opacity = buildOpacity(map, SIGHT_SCALE);
  const open = routes.find(({ at }) =>
    inTheOpen(opacity, map.width, footprintCells({ ...at, size: token.size }), target),
  );
  if (open) return { ...open, behind: false };
  return routes[0] ? { ...routes[0], behind: true } : null;
}

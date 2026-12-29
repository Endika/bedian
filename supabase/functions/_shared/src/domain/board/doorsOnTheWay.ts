// Generated from src/domain/board/doorsOnTheWay.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { cellsBesideEdge, touchesEdge, withEdgeAt } from './doors.ts';
import type { Cell, EdgeAddress } from './edges.ts';
import type { DoorState, GridMap, MapToken } from './GridMap.ts';

export type ShutDoor = { edge: EdgeAddress; state: Exclude<DoorState, 'open'> };

/** Locked ones included. A secret door is a wall to whoever has not found it. */
function shutDoors(map: GridMap): ShutDoor[] {
  return (['horizontal', 'vertical'] as const).flatMap((axis) =>
    map.edges[axis].flatMap((edge, index) =>
      edge.kind === 'door' && edge.state !== 'open'
        ? [{ edge: { axis, index }, state: edge.state }]
        : [],
    ),
  );
}

export const withOpenDoors = (map: GridMap, doors: readonly EdgeAddress[]): GridMap =>
  doors.reduce((open, edge) => withEdgeAt(open, edge, { kind: 'door', state: 'open' }), map);

export const asIfOpened = (map: GridMap, locked: boolean): GridMap =>
  withOpenDoors(
    map,
    shutDoors(map)
      .filter(({ state }) => locked || state === 'closed')
      .map(({ edge }) => edge),
  );

/** The one a token puts a hand on at `at`, a cell beside it; null in a cell of the token with several. */
export function doorAtHand(map: GridMap, token: MapToken, at: Cell): ShutDoor | null {
  const [door, ...more] = shutDoors(map).filter(
    ({ edge }) =>
      touchesEdge(map, token, edge) &&
      cellsBesideEdge(map, edge).some(({ x, y }) => x === at.x && y === at.y),
  );
  return door && more.length === 0 ? door : null;
}

export function doorsOnTheWay(map: GridMap, token: MapToken, path: readonly Cell[]): ShutDoor[] {
  const steps = path.map((to, index) => ({ from: path[index - 1] ?? token, to }));
  const swept = ({ from, to }: (typeof steps)[number], { x, y }: Cell): boolean =>
    x >= Math.min(from.x, to.x) &&
    x < Math.max(from.x, to.x) + token.size &&
    y >= Math.min(from.y, to.y) &&
    y < Math.max(from.y, to.y) + token.size;
  return shutDoors(map).filter(({ edge }) => {
    const beside = cellsBesideEdge(map, edge);
    return steps.some((step) => beside.every((cell) => swept(step, cell)));
  });
}

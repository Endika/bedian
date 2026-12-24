// Generated from src/domain/board/doorsOnTheWay.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { cellsBesideEdge, withEdgeAt } from './doors.ts';
import type { Cell, EdgeAddress } from './edges.ts';
import type { DoorState, GridMap, MapToken } from './GridMap.ts';

export type ShutDoor = { edge: EdgeAddress; state: Exclude<DoorState, 'open'> };

/** The plain doors of the map that are not open, locked ones included. A secret door is a wall to whoever has not found it. */
function shutDoors(map: GridMap): ShutDoor[] {
  return (['horizontal', 'vertical'] as const).flatMap((axis) =>
    map.edges[axis].flatMap((edge, index) =>
      edge.kind === 'door' && edge.state !== 'open'
        ? [{ edge: { axis, index }, state: edge.state }]
        : [],
    ),
  );
}

/** The map with these doors open, whatever kept them shut. */
export const withOpenDoors = (map: GridMap, doors: readonly EdgeAddress[]): GridMap =>
  doors.reduce((open, edge) => withEdgeAt(open, edge, { kind: 'door', state: 'open' }), map);

/** The map as it is for whoever opens the doors it comes to, with `locked` the locked ones too. */
export const asIfOpened = (map: GridMap, locked: boolean): GridMap =>
  withOpenDoors(
    map,
    shutDoors(map)
      .filter(({ state }) => locked || state === 'closed')
      .map(({ edge }) => edge),
  );

/** The shut doors a token has to have open to walk `path`: those inside the square that each step sweeps. */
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

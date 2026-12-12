// Generated from src/domain/board/doors.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type Cell, type EdgeAddress, horizontalCount, verticalCount } from './edges.ts';
import { footprintCells } from './footprint.ts';
import type { Edge, GridMap, MapToken } from './GridMap.ts';

export type DoorAction = 'open' | 'close';

export type DoorResult =
  | { ok: true; edge: Edge; changed: boolean }
  | { ok: false; reason: 'not_a_door' | 'locked' };

const isInteger = Number.isInteger;

const listFor = (map: GridMap, { axis }: EdgeAddress): readonly Edge[] =>
  axis === 'horizontal' ? map.edges.horizontal : map.edges.vertical;

const countFor = (map: GridMap, { axis }: EdgeAddress): number =>
  axis === 'horizontal'
    ? horizontalCount(map.width, map.height)
    : verticalCount(map.width, map.height);

const isEdgeOf = (map: GridMap, address: EdgeAddress): boolean =>
  isInteger(address.index) && address.index >= 0 && address.index < countFor(map, address);

/** The edge at an address, or null when the address is not on the map. */
export function edgeAt(map: GridMap, address: EdgeAddress): Edge | null {
  return isEdgeOf(map, address) ? (listFor(map, address)[address.index] as Edge) : null;
}

/** The map with `edge` at `address`, which must be on the map. */
export function withEdgeAt(map: GridMap, address: EdgeAddress, edge: Edge): GridMap {
  const edges = { horizontal: [...map.edges.horizontal], vertical: [...map.edges.vertical] };
  edges[address.axis][address.index] = edge;
  return { ...map, edges };
}

/**
 * The two cells that an edge divides, in reading order; one of them is outside the map for an edge
 * on the border. The address must be on the map.
 */
export function cellsBesideEdge(map: GridMap, { axis, index }: EdgeAddress): [Cell, Cell] {
  if (axis === 'horizontal') {
    const x = index % map.width;
    const y = Math.floor(index / map.width);
    return [
      { x, y: y - 1 },
      { x, y },
    ];
  }
  const x = index % (map.width + 1);
  const y = Math.floor(index / (map.width + 1));
  return [
    { x: x - 1, y },
    { x, y },
  ];
}

/** Whether the token stands against the edge: one of the cells it covers is beside it. */
export function touchesEdge(map: GridMap, token: MapToken, address: EdgeAddress): boolean {
  const beside = cellsBesideEdge(map, address);
  return footprintCells(token).some((cell) =>
    beside.some((other) => other.x === cell.x && other.y === cell.y),
  );
}

/**
 * What opening or closing the edge does. Only a plain door can be worked: a secret door is no door
 * to whoever has not found it, and one that is locked does not move for either action. A door that
 * is already as asked stays as it is and is said not to have changed.
 */
export function workDoor(edge: Edge, action: DoorAction): DoorResult {
  if (edge.kind !== 'door') return { ok: false, reason: 'not_a_door' };
  if (edge.state === 'locked') return { ok: false, reason: 'locked' };
  const state = action === 'open' ? 'open' : 'closed';
  return { ok: true, edge: { kind: 'door', state }, changed: edge.state !== state };
}

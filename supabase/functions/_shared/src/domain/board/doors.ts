// Generated from src/domain/board/doors.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type Cell, type EdgeAddress, horizontalCount, verticalCount } from './edges.ts';
import { footprintCells } from './footprint.ts';
import type { Edge, GridMap, MapToken } from './GridMap.ts';

/** What can be asked of a door; the two that reveal are for a secret door and for the game master. */
export type DoorAction = 'open' | 'close' | 'reveal' | 'reveal_open';

type PlainDoor = Extract<Edge, { kind: 'door' }>;

export type DoorResult =
  | { ok: true; edge: PlainDoor; changed: boolean }
  | { ok: false; reason: 'not_a_door' | 'locked' | 'not_secret' };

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
export function cellsBesideEdge(
  map: Pick<GridMap, 'width'>,
  { axis, index }: EdgeAddress,
): [Cell, Cell] {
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
 * What the action does to the edge. Only a plain door can be opened or closed: a secret door is no door
 * to whoever has not found it, and one that is locked does not move for either action. A door that is
 * already as asked is said not to have changed.
 */
export function workDoor(edge: Edge, action: DoorAction): DoorResult {
  if (action === 'reveal' || action === 'reveal_open')
    return revealDoor(edge, action === 'reveal_open');
  if (edge.kind !== 'door') return { ok: false, reason: 'not_a_door' };
  if (edge.state === 'locked') return { ok: false, reason: 'locked' };
  const state = action === 'open' ? 'open' : 'closed';
  return { ok: true, edge: { kind: 'door', state }, changed: edge.state !== state };
}

/**
 * A secret door found: it becomes a plain door that keeps its state. Asked to open it as well, a closed
 * one opens and a locked one stays locked, as any locked door does.
 */
function revealDoor(edge: Edge, open: boolean): DoorResult {
  if (edge.kind !== 'secretDoor') return { ok: false, reason: 'not_secret' };
  const state = open && edge.state === 'closed' ? 'open' : edge.state;
  return { ok: true, edge: { kind: 'door', state }, changed: true };
}

// Generated from src/domain/board/doors.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type Cell, type EdgeAddress, horizontalCount, verticalCount } from './edges.ts';
import { footprintCells } from './footprint.ts';
import type { Edge, GridMap, MapToken } from './GridMap.ts';

/** The two that reveal are for a secret door and for the game master. */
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

export function edgeAt(map: GridMap, address: EdgeAddress): Edge | null {
  return isEdgeOf(map, address) ? (listFor(map, address)[address.index] as Edge) : null;
}

export function withEdgeAt(map: GridMap, address: EdgeAddress, edge: Edge): GridMap {
  const edges = { horizontal: [...map.edges.horizontal], vertical: [...map.edges.vertical] };
  edges[address.axis][address.index] = edge;
  return { ...map, edges };
}

/**
 * In reading order; one is outside the map for an edge on the border. `address` must be on the map.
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

export function touchesEdge(map: GridMap, token: MapToken, address: EdgeAddress): boolean {
  const beside = cellsBesideEdge(map, address);
  return footprintCells(token).some((cell) =>
    beside.some((other) => other.x === cell.x && other.y === cell.y),
  );
}

/**
 * Only a plain door opens or closes: a secret door is no door to whoever has not found it, and a
 * locked one does not move.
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
 * A found secret door becomes a plain one keeping its state; asked to open too, a closed one opens
 * and a locked one stays locked.
 */
function revealDoor(edge: Edge, open: boolean): DoorResult {
  if (edge.kind !== 'secretDoor') return { ok: false, reason: 'not_secret' };
  const state = open && edge.state === 'closed' ? 'open' : edge.state;
  return { ok: true, edge: { kind: 'door', state }, changed: true };
}

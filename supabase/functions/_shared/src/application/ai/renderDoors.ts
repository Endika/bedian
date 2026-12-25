// Generated from src/application/ai/renderDoors.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { cellsBesideEdge } from '../../domain/board/doors.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { NamedRoom } from '../../domain/board/rooms.ts';
import { roomLabel } from './renderRooms.ts';

/** The most doors a scene tells of. */
export const MAX_SCENE_DOORS = 12;

const UNSEEN_ROOMS =
  ', and the rooms it joins; an unseen room is for you to know the way: take the party there when they ask for that door or that place, but never say its name nor what it holds before they go in';

const AXES = ['vertical', 'horizontal'] as const;

type DoorMap = Pick<GridMap, 'width' | 'height' | 'edges'>;

type Door = { open: boolean; between: readonly [Cell, Cell] };

/** The doors of the map; a secret one nobody has found is no door here. */
const doorsOf = (map: DoorMap): Door[] =>
  AXES.flatMap((axis) =>
    map.edges[axis].flatMap((edge, index) =>
      edge.kind === 'door'
        ? [{ open: edge.state === 'open', between: cellsBesideEdge(map, { axis, index }) }]
        : [],
    ),
  );

export const hasDoors = (map: DoorMap): boolean => doorsOf(map).length > 0;

/**
 * The doors beside a cell that is `known`, nearest to the party first, so that "the way out" or "back to the entrance"
 * has a place on the board. That one is locked is not told: whoever tries it finds out. With `rooms`, which only the game
 * master is given, each door also says the rooms at its two sides.
 */
export function describeDoors(
  map: DoorMap,
  party: readonly Cell[],
  known: (index: number) => boolean,
  rooms: readonly NamedRoom[] = [],
): string {
  const isInside = ({ x, y }: Cell) => x >= 0 && y >= 0 && x < map.width && y < map.height;
  const indexOf = ({ x, y }: Cell) => y * map.width + x;
  const isKnown = (cell: Cell) => isInside(cell) && known(indexOf(cell));
  const distance = ({ between: [, cell] }: Door) =>
    Math.min(...party.map(({ x, y }) => Math.max(Math.abs(x - cell.x), Math.abs(y - cell.y))));
  const near = doorsOf(map)
    .filter(({ between }) => between.some(isKnown))
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, MAX_SCENE_DOORS);
  if (near.length === 0) return '';
  const side = (cell: Cell) =>
    isInside(cell) ? roomLabel(rooms, indexOf(cell), known) : 'off the map';
  const joins = (a: Cell, b: Cell) => (rooms.length === 0 ? '' : `, from ${side(a)} to ${side(b)}`);
  return [
    `Doors in sight (the two cells each stands between${rooms.length === 0 ? '' : UNSEEN_ROOMS}):`,
    ...near.map(
      ({ open, between: [a, b] }) =>
        `- ${open ? 'open' : 'closed'} between ${a.x},${a.y} and ${b.x},${b.y}${joins(a, b)}`,
    ),
  ].join('\n');
}

// Generated from src/application/ai/renderRooms.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../../domain/board/edges.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { NamedRoom } from '../../domain/board/rooms.ts';

/** The most rooms a scene tells of. */
export const MAX_SCENE_ROOMS = 20;

type Known = (index: number) => boolean;

const span = (values: readonly number[]): string => `${Math.min(...values)}-${Math.max(...values)}`;

/** The rooms the party has seen something of, with where each lies and whether the party is in it, so that a room said by its name has a place on the board. */
export function describeRooms(
  { width }: Pick<GridMap, 'width'>,
  rooms: readonly NamedRoom[],
  party: readonly Cell[],
  known: Known,
): string {
  const seen = rooms.filter(({ cells }) => cells.some(known)).slice(0, MAX_SCENE_ROOMS);
  if (seen.length === 0) return '';
  const standing = new Set(party.map(({ x, y }) => y * width + x));
  return [
    'Rooms the party has seen (name, columns and rows it spans):',
    ...seen.map(({ name, cells }) => {
      const columns = span(cells.map((cell) => cell % width));
      const rows = span(cells.map((cell) => Math.floor(cell / width)));
      const here = cells.some((cell) => standing.has(cell)) ? ', the party is here' : '';
      return `- ${JSON.stringify(name)} columns ${columns}, rows ${rows}${here}`;
    }),
  ].join('\n');
}

/** What a door is said to lead to from the cell at `index`; a room the party has not seen is marked, for its name is still a secret. */
export function roomLabel(rooms: readonly NamedRoom[], index: number, known: Known): string {
  const room = rooms.find(({ cells }) => cells.includes(index));
  if (!room) return 'no named room';
  return `${JSON.stringify(room.name)}${room.cells.some(known) ? '' : ' (unseen)'}`;
}

// Generated from src/domain/board/passages.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import { entranceOf } from './entrance.ts';
import type { GridMap } from './GridMap.ts';
import { openGroundOf } from './openGround.ts';
import { regionsOf } from './regions.ts';

export type Side = 'left' | 'right' | 'top' | 'bottom';

const OPPOSITE: Readonly<Record<Side, Side>> = {
  left: 'right',
  right: 'left',
  top: 'bottom',
  bottom: 'top',
};

/** As a part of the way from the middle of the map to its border. */
const NEAR_A_SIDE = 0.5;

export const passageTo = (map: GridMap, boardId: string): Cell | null => {
  const passage = map.passages?.find(({ to }) => to === boardId);
  return passage ? { x: passage.x, y: passage.y } : null;
};

/** The way it already has stays where it is, as a door does. */
export const withPassage = (map: GridMap, boardId: string, { x, y }: Cell): GridMap =>
  passageTo(map, boardId)
    ? map
    : { ...map, passages: [...(map.passages ?? []), { to: boardId, x, y }] };

function sideOf({ width, height }: GridMap, { x, y }: Cell): Side | null {
  const across = (2 * x + 1) / width - 1;
  const down = (2 * y + 1) / height - 1;
  if (Math.max(Math.abs(across), Math.abs(down)) < NEAR_A_SIDE) return null;
  if (Math.abs(across) >= Math.abs(down)) {
    return Math.sign(across) === -1 ? 'left' : 'right';
  }
  return Math.sign(down) === -1 ? 'top' : 'bottom';
}

export function arrivalSide(from: GridMap, cell: Cell): Side | null {
  const left = sideOf(from, cell);
  return left && OPPOSITE[left];
}

const towards = (side: Side, { x, y }: Cell): number =>
  ({ left: -x, right: x, top: -y, bottom: y })[side];

const cellAt = ({ width }: GridMap, index: number): Cell => ({
  x: index % width,
  y: Math.floor(index / width),
});

/** Of the farthest cells towards that side, the nearest to `near`. */
function farthest(cells: readonly Cell[], side: Side, near: Cell): Cell {
  const away = (at: Cell): number => (at.x - near.x) ** 2 + (at.y - near.y) ** 2;
  return cells.reduce((best, at) => {
    const farther = towards(side, at) - towards(side, best);
    return farther > 0 || (farther === 0 && away(at) < away(best)) ? at : best;
  }, near);
}

/** The ground that can be walked from there without opening a door. */
const groundFrom = (map: GridMap, { x, y }: Cell): Cell[] | undefined =>
  regionsOf(map, openGroundOf(map))
    .find((cells) => cells.includes(y * map.width + x))
    ?.map((index) => cellAt(map, index));

/** Where to walk from `at` to leave by that side. Null when it is there already or no way goes there. */
export function wayOutBy(
  map: GridMap,
  at: Cell,
  side: Side,
  taken: readonly Cell[] = [],
): Cell | null {
  if (sideOf(map, at) === side) return null;
  const free = groundFrom(map, at)?.filter(
    ({ x, y }) => !taken.some((other) => other.x === x && other.y === y),
  );
  const out = farthest(free ?? [], side, at);
  return sideOf(map, out) === side ? out : null;
}

/**
 * The farthest cell towards the arrival side, then nearest to the entrance, reachable from the
 * entrance without opening a door, so nobody comes out somewhere shut or secret. Null when `cell`
 * is by no side or there is no entrance.
 */
export function wayInFrom(map: GridMap, from: GridMap, cell: Cell): Cell | null {
  const entrance = entranceOf(map);
  const side = arrivalSide(from, cell);
  if (!entrance || !side) return null;
  return farthest(groundFrom(map, entrance) ?? [], side, entrance);
}

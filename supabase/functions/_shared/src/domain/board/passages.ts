// Generated from src/domain/board/passages.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import { entranceOf } from './entrance.ts';
import type { GridMap } from './GridMap.ts';
import { openGroundOf } from './openGround.ts';
import { reachedFrom } from './regions.ts';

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

/** The first of the farthest cells towards that side; `near` when there is none beyond it. */
const farthest = (cells: readonly Cell[], side: Side, near: Cell): Cell =>
  cells.reduce((best, at) => (towards(side, at) > towards(side, best) ? at : best), near);

/** The ground that can be walked from there without opening a door, the nearest on foot first. */
function groundFrom(map: GridMap, { x, y }: Cell): Cell[] {
  const ground = openGroundOf(map);
  // Stryker disable next-line ArrayDeclaration: equivalent, what is no cell is never the farthest
  if (!ground(1, x, y)) return [];
  return reachedFrom(map, ground, y * map.width + x).map((index) => cellAt(map, index));
}

/**
 * Where to walk from `at` to leave by that side: the border the nearest on foot to the middle of the
 * place, so that its gate is the same wherever they stand. Null when they are there or no way goes.
 */
export function wayOutBy(map: GridMap, at: Cell, side: Side, taken: readonly Cell[]): Cell | null {
  const away = ({ x, y }: Cell): number =>
    Math.hypot(x - (map.width - 1) / 2, y - (map.height - 1) / 2);
  const middle = groundFrom(map, at).reduce(
    (best, cell) => (away(cell) < away(best) ? cell : best),
    at,
  );
  const same = (one: Cell, other: Cell): boolean => one.x === other.x && one.y === other.y;
  const free = groundFrom(map, middle).filter(
    (cell) => same(cell, at) || !taken.some((other) => same(cell, other)),
  );
  const out = farthest(free, side, middle);
  return sideOf(map, out) === side && !same(out, at) ? out : null;
}

/**
 * The farthest cell towards the arrival side, then nearest on foot to the entrance, reachable from the
 * entrance without opening a door, so nobody comes out somewhere shut or secret. Null when `cell`
 * is by no side or there is no entrance.
 */
export function wayInFrom(map: GridMap, from: GridMap, cell: Cell): Cell | null {
  const entrance = entranceOf(map);
  const side = arrivalSide(from, cell);
  if (!entrance || !side) return null;
  return farthest(groundFrom(map, entrance), side, entrance);
}

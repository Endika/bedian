// Generated from src/domain/board/passages.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import { entranceOf } from './entrance.ts';
import type { GridMap } from './GridMap.ts';
import { openGroundOf } from './openGround.ts';
import { regionsOf } from './regions.ts';

/** A side of a map as it is drawn, with the north at the top. */
export type Side = 'left' | 'right' | 'top' | 'bottom';

const OPPOSITE: Readonly<Record<Side, Side>> = {
  left: 'right',
  right: 'left',
  top: 'bottom',
  bottom: 'top',
};

/** How near a side a cell has to be, as a part of the map from its middle to its border, to count as leaving by it. */
const NEAR_A_SIDE = 0.5;

/** The cell that joins the map to the board `boardId`, or null when nobody has gone from one to the other. */
export const passageTo = (map: GridMap, boardId: string): Cell | null => {
  const passage = map.passages?.find(({ to }) => to === boardId);
  return passage ? { x: passage.x, y: passage.y } : null;
};

/** The map with the way to `boardId` on `cell`; the one it has already stays where it is, as a door does. */
export const withPassage = (map: GridMap, boardId: string, { x, y }: Cell): GridMap =>
  passageTo(map, boardId)
    ? map
    : { ...map, passages: [...(map.passages ?? []), { to: boardId, x, y }] };

/** The side of the map a cell is by, or null when it is near none. */
function sideOf({ width, height }: GridMap, { x, y }: Cell): Side | null {
  const across = (2 * x + 1) / width - 1;
  const down = (2 * y + 1) / height - 1;
  if (Math.max(Math.abs(across), Math.abs(down)) < NEAR_A_SIDE) return null;
  if (Math.abs(across) >= Math.abs(down)) {
    return Math.sign(across) === -1 ? 'left' : 'right';
  }
  return Math.sign(down) === -1 ? 'top' : 'bottom';
}

/** The side a party comes into the next place by when it leaves `from` by `cell`: out by the east, in by the west. Null when it leaves by no side. */
export function arrivalSide(from: GridMap, cell: Cell): Side | null {
  const left = sideOf(from, cell);
  return left && OPPOSITE[left];
}

/** How far towards `side` a cell is. */
const towards = (side: Side, { x, y }: Cell): number =>
  ({ left: -x, right: x, top: -y, bottom: y })[side];

/**
 * Where a party that left `from` by `cell` comes into a map it knows by another way: who goes out by the east comes in
 * by the west. It is the farthest cell towards that side, and of those the nearest to the entrance, that can be walked to
 * from the entrance without opening a door, so that nobody comes out in a place that is shut or still secret. Null when it
 * left by no side, or the map has no entrance.
 */
export function wayInFrom(map: GridMap, from: GridMap, cell: Cell): Cell | null {
  const entrance = entranceOf(map);
  const side = arrivalSide(from, cell);
  if (!entrance || !side) return null;
  const region = regionsOf(map, openGroundOf(map)).find((cells) =>
    cells.includes(entrance.y * map.width + entrance.x),
  );
  if (!region) return entrance;
  const away = (at: Cell): number => (at.x - entrance.x) ** 2 + (at.y - entrance.y) ** 2;
  return region
    .map((index) => ({ x: index % map.width, y: Math.floor(index / map.width) }))
    .reduce((best, at) => {
      const farther = towards(side, at) - towards(side, best);
      return farther > 0 || (farther === 0 && away(at) < away(best)) ? at : best;
    }, entrance);
}

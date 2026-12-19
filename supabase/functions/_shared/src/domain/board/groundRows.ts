// Generated from src/domain/board/groundRows.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GridMap } from './GridMap.ts';
import { openGroundOf } from './openGround.ts';

export type GroundMap = Pick<
  GridMap,
  'width' | 'height' | 'terrain' | 'diagonals' | 'edges' | 'props'
>;

/** The ground by rows and how many of the cells looked at are not ground: with none, there is nothing to warn of. */
export type Ground = { rows: GroundRow[]; blocked: number };

type Anchor = { x: number; y: number; size: number };

/** The ground of one row of the map, as inclusive ranges of columns, from the left. */
export type GroundRow = { y: number; ranges: readonly (readonly [number, number])[] };

/**
 * The cells a creature can stand on within `radius` cells of any anchor, by row, as ranges of columns; only the
 * cells that `known` says so of, so that a room nobody has seen is not described.
 */
export function groundRows(
  map: GroundMap,
  anchors: readonly Anchor[],
  radius: number,
  known: (x: number, y: number) => boolean,
): Ground {
  const open = openGroundOf(map);
  const near = new Set<number>();
  for (const { x, y, size } of anchors) {
    for (let row = y - radius; row < y + size + radius; row++) {
      for (
        let column = Math.max(0, x - radius);
        column < Math.min(map.width, x + size + radius);
        column++
      ) {
        near.add(row * map.width + column);
      }
    }
  }
  const rows: GroundRow[] = [];
  let blocked = 0;
  for (let y = 0; y < map.height; y++) {
    const ranges: [number, number][] = [];
    for (let x = 0; x < map.width; x++) {
      if (!near.has(y * map.width + x) || !known(x, y)) continue;
      if (!open(1, x, y)) {
        blocked++;
        continue;
      }
      const last = ranges[ranges.length - 1];
      if (last && last[1] === x - 1) last[1] = x;
      else ranges.push([x, x]);
    }
    if (ranges.length > 0) rows.push({ y, ranges });
  }
  return { rows, blocked };
}

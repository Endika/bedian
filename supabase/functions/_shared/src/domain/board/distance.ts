// Generated from src/domain/board/distance.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from './BoardToken.ts';
import type { Cell } from './edges.ts';
import type { GridMap } from './GridMap.ts';

export type Footprint = Pick<BoardToken, 'x' | 'y' | 'size'>;

const gap = (from: number, size: number, to: number, toSize: number): number =>
  Math.max(0, to - (from + size - 1), from - (to + toSize - 1));

/** A diagonal step counts as a straight one, as it does for a walk. */
export const cellsBetween = (a: Footprint, b: Footprint): number =>
  Math.max(gap(a.x, a.size, b.x, b.size), gap(a.y, a.size, b.y, b.size));

export const distanceFeet = (
  { cellFeet }: Pick<GridMap, 'cellFeet'>,
  a: Footprint,
  b: Footprint,
): number => cellsBetween(a, b) * cellFeet;

const nearest = (from: number, to: number, size: number): number =>
  Math.min(Math.max(from, to), to + size - 1);

/** The cell of `to` that is closest to `from`: what is thrown at a big creature goes to its near side, not to its corner. */
export const nearestCell = (from: Cell, to: Footprint): Cell => ({
  x: nearest(from.x, to.x, to.size),
  y: nearest(from.y, to.y, to.size),
});

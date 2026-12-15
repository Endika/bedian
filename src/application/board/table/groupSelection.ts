import type { Cell } from '../../../domain/board/edges';
import { footprintCells } from '../../../domain/board/footprint';
import type { Point } from '../editor/snapToEdge';
import { cellOfPoint } from './cellAt';

/** A block of cells, both corners included. */
export type CellRect = { from: Cell; to: Cell };

/** The cells a drag from one point to another covers, given in map pixels, whichever way it went. */
export function cellRectBetween(a: Point, b: Point, cellPx: number): CellRect {
  const first = cellOfPoint(a, cellPx);
  const last = cellOfPoint(b, cellPx);
  return {
    from: { x: Math.min(first.x, last.x), y: Math.min(first.y, last.y) },
    to: { x: Math.max(first.x, last.x), y: Math.max(first.y, last.y) },
  };
}

/** The tokens that cover at least one cell of the block, a large one included when only a corner of it is in. */
export function tokensInRect<T extends Cell & { size: number }>(
  tokens: readonly T[],
  rect: CellRect,
): T[] {
  return tokens.filter((token) =>
    footprintCells(token).some(
      ({ x, y }) => x >= rect.from.x && x <= rect.to.x && y >= rect.from.y && y <= rect.to.y,
    ),
  );
}

/** The ids without `id` if they had it, with it at the end if not. */
export const toggleId = (ids: readonly string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((known) => known !== id) : [...ids, id];

/** The ids followed by the new ones among `more`, each once. */
export const addIds = (ids: readonly string[], more: readonly string[]): string[] => [
  ...ids,
  ...more.filter((id) => !ids.includes(id)),
];

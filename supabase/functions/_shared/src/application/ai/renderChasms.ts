// Generated from src/application/ai/renderChasms.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { CHASM_FEET } from '../../domain/board/chasm.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { GroundRow } from '../../domain/board/groundRows.ts';
import { rowText } from './renderGround.ts';

export const MAX_CHASM_ROWS = 12;

/** The rows nearest to the party, with only what it knows. */
export function describeChasms(
  { width, height, floor }: Pick<GridMap, 'width' | 'height' | 'floor'>,
  party: readonly Cell[],
  known: (index: number) => boolean,
): string {
  const rows: GroundRow[] = [];
  // Stryker disable next-line EqualityOperator: equivalent, there is no floor past the last row
  for (let y = 0; y < height; y++) {
    const ranges: [number, number][] = [];
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (floor[index] !== 'chasm' || !known(index)) continue;
      const last = ranges.at(-1);
      if (last?.[1] === x - 1) last[1] = x;
      else ranges.push([x, x]);
    }
    if (ranges.length > 0) rows.push({ y, ranges });
  }
  if (rows.length === 0) return '';
  const distance = (row: GroundRow) => Math.min(...party.map(({ y }) => Math.abs(y - row.y)));
  return [
    `A chasm ${CHASM_FEET} feet deep (row y: columns x). Nobody walks into it, and a push over its edge sends a creature down; whoever says that they jump into it is asked whether they mean it, and stays at the edge:`,
    ...rows
      .sort((a, b) => distance(a) - distance(b))
      .slice(0, MAX_CHASM_ROWS)
      .map(rowText),
  ].join('\n');
}

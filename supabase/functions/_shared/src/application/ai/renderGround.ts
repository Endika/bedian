// Generated from src/application/ai/renderGround.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  type Ground,
  type GroundMap,
  type GroundRow,
  groundRows,
} from '../../domain/board/groundRows.ts';
import { estimateTokens, newestThatFit } from './tokenEstimate.ts';

/** In estimated tokens. */
export const MAX_GROUND_TOKENS = 300;

/** In cells. */
export const GROUND_RADIUS = 40;

const rangeText = ([from, to]: readonly [number, number]): string =>
  from === to ? `${from}` : `${from}-${to}`;

export const rowText = ({ y, ranges }: GroundRow): string =>
  `${y}: ${ranges.map(rangeText).join(',')}`;

export const renderGround = (rows: readonly GroundRow[]): string =>
  rows.length === 0
    ? ''
    : [
        'Ground near the party and the creatures in sight (row y: columns x where a creature can stand; any other cell here is not ground, never put a token there):',
        ...rows.map(rowText),
      ].join('\n');

type Anchor = { x: number; y: number; size: number };

/** Nothing when every cell looked at is ground. */
export function describeGround(
  map: GroundMap,
  anchors: readonly Anchor[],
  known: (x: number, y: number) => boolean,
): string {
  let radius = GROUND_RADIUS;
  let ground = groundRows(map, anchors, radius, known);
  while (radius > 1 && !fits(ground)) ground = groundRows(map, anchors, --radius, known);
  if (ground.blocked === 0) return '';
  return renderGround(newestThatFit(ground.rows, renderGround, MAX_GROUND_TOKENS));
}

const fits = ({ rows }: Ground): boolean => estimateTokens(renderGround(rows)) <= MAX_GROUND_TOKENS;

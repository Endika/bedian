import { cellOfCode } from '../../../domain/board/areaCells';
import type { Cell } from '../../../domain/board/edges';
import { gridLine } from '../../../domain/board/gridLine';
import type { AreaScene } from '../scenes';
import type { AreaPlan, Blast, Flight, Frame, Options, Placed, Point, Tag } from './Plan';
import { cellOf, centre, covered, degrees, distance, found } from './sight';
import { kindOf, wordsOf } from './telling';
import { timingOf, travelMs } from './timing';

/** In cells, past the farthest creature. */
const BLAST_MARGIN = 0.75;
const MIN_BLAST = 1.5;

const middleOf = (points: readonly Point[]): Point => ({
  x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
  y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
});

/** A one cell token has its middle half a cell in. */
const cellAt = ({ x, y }: Point): Cell => ({ x: Math.floor(x), y: Math.floor(y) });

/**
 * Fog up to and including the middle stops it; the middle comes from the told cells, else the
 * creatures in view.
 */
function areaFlight(
  frame: Frame,
  { calm, short }: Options,
  caster: Placed,
  to: Point,
): { flight: Flight | null; travel: number } {
  const from = centre(caster);
  const cells = distance(from, to);
  const travel = travelMs(false, cells, short);
  const open = gridLine(cellOf(caster), cellAt(to))
    .slice(1)
    .every((cell) => !covered(frame, cell));
  if (cells === 0 || !open) return { flight: null, travel };
  const ms = calm ? 0 : travel;
  return {
    flight: { from, to, ms, angle: degrees(from, to), length: cells, exits: false },
    travel,
  };
}

type Ground = { top: number; bottom: number; left: number; right: number };

function groundOf(blast: Blast): Ground {
  if (blast.kind === 'disc') {
    const { centre: middle, radius } = blast;
    return {
      top: middle.y - radius,
      bottom: middle.y + radius,
      left: middle.x - radius,
      right: middle.x + radius,
    };
  }
  const xs = blast.cells.map(({ x }) => x);
  const ys = blast.cells.map(({ y }) => y);
  return {
    top: Math.min(...ys),
    bottom: Math.max(...ys) + 1,
    left: Math.min(...xs),
    right: Math.max(...xs) + 1,
  };
}

const TAG_ROOM = 2;
const BELOW_TOKEN = 0.75;

/**
 * Below the area and lowest creature, or above the highest when there is more room up, so it covers
 * no number.
 */
function tagOf(frame: Frame, ground: Ground, struck: readonly Point[]): Tag {
  const lowest = Math.max(ground.bottom, ...struck.map(({ y }) => y + BELOW_TOKEN));
  const highest = Math.min(ground.top, ...struck.map(({ y }) => y));
  const across = (ground.left + ground.right) / 2;
  const roomBelow = frame.bounds.height - lowest;
  const below = roomBelow >= TAG_ROOM || roomBelow >= highest;
  return {
    at: { x: across, y: below ? lowest : highest },
    above: !below,
    within: frame.bounds.width,
  };
}

export function planArea(scene: AreaScene, frame: Frame, options: Options): AreaPlan | null {
  const caster = found(frame, scene.by);
  const struck = scene.hits.flatMap(({ who, amount }) => {
    const token = found(frame, who);
    return token === null ? [] : [{ at: centre(token), amount }];
  });
  const told = scene.cells === null ? null : scene.cells.map(cellOfCode);
  if (told === null && struck.length === 0) return null;
  const middle =
    told === null
      ? middleOf(struck.map(({ at }) => at))
      : middleOf(told.map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 })));
  const { flight, travel } =
    caster === null ? { flight: null, travel: 0 } : areaFlight(frame, options, caster, middle);
  const blast: Blast =
    told === null
      ? {
          kind: 'disc',
          centre: middle,
          radius: Math.max(
            MIN_BLAST,
            BLAST_MARGIN + Math.max(...struck.map(({ at }) => distance(middle, at))),
          ),
        }
      : { kind: 'cells', cells: told };
  return {
    ...timingOf(options, travel),
    ...kindOf(scene.damageTypeId),
    kind: 'area',
    origin: caster === null ? null : centre(caster),
    flight,
    blast,
    tag: tagOf(
      frame,
      groundOf(blast),
      struck.map(({ at }) => at),
    ),
    landings: struck.map(({ at, amount }) => ({
      at,
      verdict: 'hit',
      amount,
      words: wordsOf('hit', amount),
    })),
  };
}

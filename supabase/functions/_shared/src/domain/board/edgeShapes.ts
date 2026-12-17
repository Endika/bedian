// Generated from src/domain/board/edgeShapes.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type Cell, type EdgeAddress, horizontalIndex, verticalIndex } from './edges.ts';

/**
 * A point on the grid in half cells: both coordinates even is a corner of the grid, both odd is the
 * middle of a cell. Working in half cells keeps every test below on whole numbers.
 */
export type Centre = { x2: number; y2: number };

/** A stretch of a circle in whole degrees, clockwise from east (the plan has its y axis pointing down). */
export type Arc = { from: number; to: number };

const horizontalEdge = (width: number, height: number, x: number, y: number): EdgeAddress[] =>
  x >= 0 && x < width && y >= 0 && y <= height
    ? [{ axis: 'horizontal', index: horizontalIndex(width, x, y) }]
    : [];

const verticalEdge = (width: number, height: number, x: number, y: number): EdgeAddress[] =>
  x >= 0 && x <= width && y >= 0 && y < height
    ? [{ axis: 'vertical', index: verticalIndex(width, x, y) }]
    : [];

/**
 * The edges that follow the straight segment between two corners of the grid, dropping those outside
 * the map. The path walks one edge at a time, always to the corner that lies nearer to the segment
 * (a tie goes sideways first; this also sends it straight along the last column or row), so a long gentle slope is long runs with one step between them. It
 * starts from the left end, or the upper one when they share a column, so the same two corners give
 * the same edges in either order.
 */
export function lineEdges(a: Cell, b: Cell, width: number, height: number): EdgeAddress[] {
  // Stryker disable next-line EqualityOperator: equivalent, the same corner twice has no edges whichever way round
  const [from, to] = a.x < b.x || (a.x === b.x && a.y <= b.y) ? [a, b] : [b, a];
  const columns = to.x - from.x;
  const rows = Math.abs(to.y - from.y);
  const down = Math.sign(to.y - from.y);
  const edges: EdgeAddress[] = [];
  let { x, y } = from;
  let across = 0;
  let along = 0;
  while (across < columns || along < rows) {
    const offset = along * columns - across * rows;
    if (Math.abs(offset - rows) <= Math.abs(offset + columns)) {
      edges.push(...horizontalEdge(width, height, x, y));
      x++;
      across++;
    } else {
      edges.push(...verticalEdge(width, height, x, Math.min(y, y + down)));
      y += down;
      along++;
    }
  }
  return edges;
}

const inDisc = (centre: Centre, radius2: number, x: number, y: number): boolean =>
  (2 * x + 1 - centre.x2) ** 2 + (2 * y + 1 - centre.y2) ** 2 <= radius2 ** 2;

const MICRO_DEGREES = 1e6;
const TURN = 360 * MICRO_DEGREES;

const wrapped = (microDegrees: number): number => ((microDegrees % TURN) + TURN) % TURN;

/**
 * Whether the direction (`dx`, `dy`) falls on the arc, ends included. The angle is rounded to a
 * millionth of a degree before it is compared, so the floating point noise of `atan2` cannot move a
 * direction that lies exactly on an end (those at multiples of 45° do) to the wrong side. An arc whose
 * ends are the same angle is the whole circle.
 */
function onArc(arc: Arc | undefined, dx: number, dy: number): boolean {
  if (arc === undefined) return true;
  const sweep = wrapped((arc.to - arc.from) * MICRO_DEGREES);
  if (sweep === 0) return true;
  const angle = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * MICRO_DEGREES);
  return wrapped(angle - arc.from * MICRO_DEGREES) <= sweep;
}

/**
 * The ring of edges around the cells whose middle lies within `radius2` half cells of `centre`: every
 * edge with one such cell on one side and one that is not on the other, and only the map's own
 * edges. With an `arc`, only the edges whose middle lies in that stretch.
 */
export function ringEdges(
  centre: Centre,
  radius2: number,
  width: number,
  height: number,
  arc?: Arc,
): EdgeAddress[] {
  const edges: EdgeAddress[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x <= width; x++) {
      if (
        inDisc(centre, radius2, x - 1, y) !== inDisc(centre, radius2, x, y) &&
        onArc(arc, 2 * x - centre.x2, 2 * y + 1 - centre.y2)
      ) {
        edges.push({ axis: 'vertical', index: verticalIndex(width, x, y) });
      }
    }
  }
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x < width; x++) {
      if (
        inDisc(centre, radius2, x, y - 1) !== inDisc(centre, radius2, x, y) &&
        onArc(arc, 2 * x + 1 - centre.x2, 2 * y - centre.y2)
      ) {
        edges.push({ axis: 'horizontal', index: horizontalIndex(width, x, y) });
      }
    }
  }
  return edges;
}

/**
 * The cells from one cell to another in as straight a run as the grid allows, one per step along the
 * longer side, both ends included, as indices; exactly the diagonal at 45 degrees. A cell outside the map
 * is left out.
 */
export function cellRun(a: Cell, b: Cell, width: number, height: number): number[] {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  const cells: number[] = [];
  for (let step = 0; step <= steps; step++) {
    const x = steps === 0 ? a.x : a.x + Math.round(((b.x - a.x) * step) / steps);
    const y = steps === 0 ? a.y : a.y + Math.round(((b.y - a.y) * step) / steps);
    if (x >= 0 && y >= 0 && x < width && y < height) cells.push(y * width + x);
  }
  return cells;
}

/** The cells of the map whose middle lies within `radius2` half cells of `centre`, as indices in ascending order. */
export function discCells(
  centre: Centre,
  radius2: number,
  width: number,
  height: number,
): number[] {
  const cells: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (inDisc(centre, radius2, x, y)) cells.push(y * width + x);
    }
  }
  return cells;
}

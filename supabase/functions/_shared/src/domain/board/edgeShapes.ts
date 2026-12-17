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

/** A wall across a whole cell from corner to corner, by the index `y * width + x` of the cell. */
export type DiagonalCell = { cell: number; diagonal: 'backslash' | 'slash' };

/** A shape made of edges and of diagonal walls, which together stand where the staircase of edges would. */
export type SmoothShape = { edges: EdgeAddress[]; diagonals: DiagonalCell[] };

/**
 * The corners the straight segment between two corners of the grid passes through, one edge at a
 * time, always to the corner that lies nearer to the segment (a tie goes sideways first; this also
 * sends it straight along the last column or row), so a long gentle slope is long runs with one step
 * between them. It starts from the left end, or the upper one when they share a column, so the same
 * two corners give the same path in either order.
 */
function linePath(a: Cell, b: Cell): Cell[] {
  // Stryker disable next-line EqualityOperator: equivalent, the same corner twice has no edges whichever way round
  const [from, to] = a.x < b.x || (a.x === b.x && a.y <= b.y) ? [a, b] : [b, a];
  const columns = to.x - from.x;
  const rows = Math.abs(to.y - from.y);
  const down = Math.sign(to.y - from.y);
  const corners: Cell[] = [from];
  let { x, y } = from;
  let across = 0;
  let along = 0;
  while (across < columns || along < rows) {
    const offset = along * columns - across * rows;
    if (Math.abs(offset - rows) <= Math.abs(offset + columns)) {
      x++;
      across++;
    } else {
      y += down;
      along++;
    }
    corners.push({ x, y });
  }
  return corners;
}

/** The edge of the map between two corners one step apart, if it is on the map. */
const stepEdge = (width: number, height: number, p: Cell, q: Cell): EdgeAddress[] =>
  p.y === q.y
    ? horizontalEdge(width, height, Math.min(p.x, q.x), p.y)
    : verticalEdge(width, height, p.x, Math.min(p.y, q.y));

/** The edges that follow the straight segment between two corners of the grid, dropping those outside the map. */
export function lineEdges(a: Cell, b: Cell, width: number, height: number): EdgeAddress[] {
  const corners = linePath(a, b);
  return corners.slice(1).flatMap((q, i) => stepEdge(width, height, corners[i] as Cell, q));
}

/** The cell whose diagonal joins the ends of two steps along different axes, if the three corners turn. */
const turnAt = (
  p: Cell,
  q: Cell,
  r: Cell | undefined,
): (Cell & { diagonal: DiagonalCell['diagonal'] }) | undefined =>
  r && (p.y === q.y) !== (q.y === r.y)
    ? {
        x: Math.min(p.x, r.x),
        y: Math.min(p.y, r.y),
        diagonal: r.y === p.y + 1 ? 'backslash' : 'slash',
      }
    : undefined;

/**
 * The same line with a diagonal wall wherever the staircase turns: two steps in a row along
 * different axes meet at a corner of one cell, and that cell's diagonal joins the two ends they
 * span, so the line stays whole. Pairs are taken from the left end; a turn whose cell is off the map
 * keeps its edges.
 */
export function smoothLine(a: Cell, b: Cell, width: number, height: number): SmoothShape {
  const corners = linePath(a, b);
  const shape: SmoothShape = { edges: [], diagonals: [] };
  let i = 0;
  while (i < corners.length - 1) {
    const [p, q, r] = [corners[i], corners[i + 1], corners[i + 2]] as [
      Cell,
      Cell,
      Cell | undefined,
    ];
    const turn = turnAt(p, q, r);
    if (turn && turn.x < width && turn.y < height) {
      shape.diagonals.push({ cell: turn.y * width + turn.x, diagonal: turn.diagonal });
      i += 2;
    } else {
      shape.edges.push(...stepEdge(width, height, p, q));
      i++;
    }
  }
  return shape;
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
 * The ring of `ringEdges` with a diagonal wall in place of every step: a cell within the radius
 * with exactly two ring edges, on adjacent sides, loses them to its own diagonal, which joins the
 * far ends of the two. The cell inside is the one that goes solid, so the outer boundary stays on the
 * circle and only a little of the inside is given up; the outside cell at the same corner would
 * grow the shape past its radius. A cell with three or four ring edges (a one cell spur) and
 * a cell whose other edge is outside the arc keep their edges. The ring stays closed: each diagonal reaches
 * the same corners the two edges did.
 */
export function smoothRing(
  centre: Centre,
  radius2: number,
  width: number,
  height: number,
  arc?: Arc,
): SmoothShape {
  const ring = ringEdges(centre, radius2, width, height, arc);
  const left: Record<EdgeAddress['axis'], Set<number>> = {
    horizontal: new Set(),
    vertical: new Set(),
  };
  for (const { axis, index } of ring) left[axis].add(index);
  const diagonals: DiagonalCell[] = [];
  // Stryker disable next-line EqualityOperator: equivalent, a cell past the bottom border has no edge on its sides, so it never gets a diagonal
  for (let y = 0; y < height; y++) {
    // Stryker disable next-line EqualityOperator: equivalent, a cell past the right border only reads edges that belong to the first column, which never pair up into a diagonal
    for (let x = 0; x < width; x++) {
      if (!inDisc(centre, radius2, x, y)) continue;
      const top = horizontalIndex(width, x, y);
      const bottom = horizontalIndex(width, x, y + 1);
      const west = verticalIndex(width, x, y);
      const east = verticalIndex(width, x + 1, y);
      const onTop = left.horizontal.has(top);
      const onEast = left.vertical.has(east);
      if (onTop === left.horizontal.has(bottom) || onEast === left.vertical.has(west)) continue;
      diagonals.push({ cell: y * width + x, diagonal: onTop === onEast ? 'backslash' : 'slash' });
      left.horizontal.delete(onTop ? top : bottom);
      left.vertical.delete(onEast ? east : west);
    }
  }
  return { edges: ring.filter(({ axis, index }) => left[axis].has(index)), diagonals };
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
  // Stryker disable next-line EqualityOperator: equivalent, a cell past the bottom border has no edge on its sides, so it never gets a diagonal
  for (let y = 0; y < height; y++) {
    // Stryker disable next-line EqualityOperator: equivalent, a cell past the right border only reads edges that belong to the first column, which never pair up into a diagonal
    for (let x = 0; x < width; x++) {
      if (inDisc(centre, radius2, x, y)) cells.push(y * width + x);
    }
  }
  return cells;
}

// Generated from src/domain/board/edgeShapes.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type Cell, type EdgeAddress, horizontalIndex, verticalIndex } from './edges.ts';

/**
 * In half cells, which keeps every test on whole numbers: both coordinates even is a grid corner,
 * both odd the middle of a cell.
 */
export type Centre = { x2: number; y2: number };

/** Whole degrees, clockwise from east (y points down). */
export type Arc = { from: number; to: number };

const horizontalEdge = (width: number, height: number, x: number, y: number): EdgeAddress[] =>
  x >= 0 && x < width && y >= 0 && y <= height
    ? [{ axis: 'horizontal', index: horizontalIndex(width, x, y) }]
    : [];

const verticalEdge = (width: number, height: number, x: number, y: number): EdgeAddress[] =>
  x >= 0 && x <= width && y >= 0 && y < height
    ? [{ axis: 'vertical', index: verticalIndex(width, x, y) }]
    : [];

/** `cell` is `y * width + x`. */
export type DiagonalCell = { cell: number; diagonal: 'backslash' | 'slash' };

export type SmoothShape = { edges: EdgeAddress[]; diagonals: DiagonalCell[] };

/**
 * Corner to corner, always to the one nearer the segment; a tie goes sideways first, which also
 * keeps it straight along the last column or row. It starts from the left (or upper) end, so both
 * orders give the same path.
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

const stepEdge = (width: number, height: number, p: Cell, q: Cell): EdgeAddress[] =>
  p.y === q.y
    ? horizontalEdge(width, height, Math.min(p.x, q.x), p.y)
    : verticalEdge(width, height, p.x, Math.min(p.y, q.y));

export function lineEdges(a: Cell, b: Cell, width: number, height: number): EdgeAddress[] {
  const corners = linePath(a, b);
  return corners.slice(1).flatMap((q, i) => stepEdge(width, height, corners[i] as Cell, q));
}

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
 * Puts a diagonal wall wherever the staircase turns, keeping the line whole. Turns are paired from
 * the left end; one whose cell is off the map keeps its edges.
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
 * Ends included; equal ends mean the whole circle. The angle is rounded so that `atan2` noise
 * cannot push a direction lying exactly on an end (multiples of 45°) off the arc.
 */
function onArc(arc: Arc | undefined, dx: number, dy: number): boolean {
  if (arc === undefined) return true;
  const sweep = wrapped((arc.to - arc.from) * MICRO_DEGREES);
  if (sweep === 0) return true;
  const angle = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * MICRO_DEGREES);
  return wrapped(angle - arc.from * MICRO_DEGREES) <= sweep;
}

/** `radius2` is in half cells. With an `arc`, only the edges whose middle lies in it. */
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
 * A cell inside the radius with exactly two adjacent ring edges trades them for its diagonal. The
 * inside cell goes solid, not the outside one, so the shape never grows past its radius. The ring
 * stays closed.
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
 * One cell per step along the longer side, ends included, as indices; cells outside the map are
 * left out.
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

/** Ascending; `radius2` is in half cells. */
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

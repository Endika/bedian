import {
  type Cell,
  type EdgeAddress,
  horizontalIndex,
  verticalIndex,
} from '../../../domain/board/edges';

export type Point = { x: number; y: number };

/** The map as the pointer sees it: its size in cells and the side of a cell in map pixels. */
export type Layout = { width: number; height: number; cellPx: number };

/** How far from a grid line a pointer still grabs it, as a share of a cell. */
export const SNAP_SHARE = 0.3;

export const snapTolerance = (cellPx: number): number => cellPx * SNAP_SHARE;

const clamp = (value: number, max: number): number => Math.min(Math.max(value, 0), max);

/**
 * The edge nearest to a pointer position (in map pixels, the origin at the top left corner of the map),
 * or null when the pointer is farther than `tolerance` from every grid line, which is the middle of a cell,
 * or off the map. Near a corner, where both a horizontal and a vertical line are within reach, `prefer`
 * decides when it is given (a drag keeps to the direction it moves in); otherwise the nearer line wins
 * and the horizontal one on a tie.
 */
export function snapToEdge(
  point: Point,
  layout: Layout,
  tolerance: number,
  prefer?: EdgeAddress['axis'],
): EdgeAddress | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const { width, height, cellPx } = layout;
  const u = point.x / cellPx;
  const v = point.y / cellPx;
  const slack = tolerance / cellPx;
  if (u < -slack || v < -slack || u > width + slack || v > height + slack) return null;

  const column = Math.round(u);
  const row = Math.round(v);
  const nearVertical = Math.abs(u - column) * cellPx;
  const nearHorizontal = Math.abs(v - row) * cellPx;
  const vertical = nearVertical <= tolerance;
  const horizontal = nearHorizontal <= tolerance;
  if (!vertical && !horizontal) return null;

  const nearer = prefer ? prefer === 'horizontal' : nearHorizontal <= nearVertical;
  if (horizontal && (!vertical || nearer)) {
    return {
      axis: 'horizontal',
      index: horizontalIndex(width, clamp(Math.floor(u), width - 1), clamp(row, height)),
    };
  }
  return {
    axis: 'vertical',
    index: verticalIndex(width, clamp(column, width), clamp(Math.floor(v), height - 1)),
  };
}

const sameAddress = (a: EdgeAddress | null, b: EdgeAddress | null): boolean =>
  a === b || (a !== null && b !== null && a.axis === b.axis && a.index === b.index);

/** Points on the segment from `from` to `to`, at most a quarter of a cell apart, both ends included. */
function along(from: Point, to: Point, cellPx: number): Point[] {
  const steps = Math.max(1, Math.ceil((Math.hypot(to.x - from.x, to.y - from.y) / cellPx) * 4));
  return Array.from({ length: steps + 1 }, (_, step) => ({
    x: from.x + ((to.x - from.x) * step) / steps,
    y: from.y + ((to.y - from.y) * step) / steps,
  }));
}

/** How much longer one direction of a movement must be than the other for it to count as running along that axis. */
export const AXIS_RATIO = 1.5;

/** The axis a movement runs along, or null when it is too diagonal to say. */
export function dominantAxis(from: Point, to: Point): EdgeAddress['axis'] | null {
  const across = Math.abs(to.x - from.x);
  const down = Math.abs(to.y - from.y);
  if (across > down * AXIS_RATIO) return 'horizontal';
  return down > across * AXIS_RATIO ? 'vertical' : null;
}

/**
 * The edges a pointer grabs on its way from one position to the next, in order and without repeats in a
 * row: a drag along the grid lines is a run of edges. Only edges of `axis` count (by default the one the
 * movement runs along; a point alone takes the nearest edge of either), so a diagonal does not leave a
 * staircase of loose edges: a movement with no clear axis grabs none.
 */
export function edgesAlong(
  from: Point,
  to: Point,
  layout: Layout,
  tolerance: number,
  axis?: EdgeAddress['axis'],
): EdgeAddress[] {
  const still = from.x === to.x && from.y === to.y;
  const only = axis ?? (still ? undefined : dominantAxis(from, to));
  if (only === null) return [];
  const run: EdgeAddress[] = [];
  for (const point of along(from, to, layout.cellPx)) {
    const edge = snapToEdge(point, layout, tolerance, only);
    if (
      edge &&
      (only === undefined || edge.axis === only) &&
      !sameAddress(edge, run.at(-1) ?? null)
    ) {
      run.push(edge);
    }
  }
  return run;
}

/** The cell under a pointer position (map pixels), or null when it is off the map. */
export function cellAt(point: Point, layout: Layout): Cell | null {
  const x = Math.floor(point.x / layout.cellPx);
  const y = Math.floor(point.y / layout.cellPx);
  return x >= 0 && y >= 0 && x < layout.width && y < layout.height ? { x, y } : null;
}

/** The cells a pointer crosses on its way from one position to the next, in order and without repeats in a row. */
export function cellsAlong(from: Point, to: Point, layout: Layout): Cell[] {
  const run: Cell[] = [];
  for (const point of along(from, to, layout.cellPx)) {
    const cell = cellAt(point, layout);
    const last = run.at(-1);
    if (cell && (last?.x !== cell.x || last.y !== cell.y)) run.push(cell);
  }
  return run;
}

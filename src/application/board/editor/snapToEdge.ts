import {
  type Cell,
  type EdgeAddress,
  horizontalIndex,
  verticalIndex,
} from '../../../domain/board/edges';
import { clamp } from '../../../domain/shared/clamp';

export type Point = { x: number; y: number };

export type Layout = { width: number; height: number; cellPx: number };

export const SNAP_SHARE = 0.3;

export const snapTolerance = (cellPx: number): number => cellPx * SNAP_SHARE;

/**
 * Null past `tolerance` from every line or off the map. Near a corner `prefer` decides (a drag
 * keeps its axis); else the nearer line, horizontal on a tie.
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
      index: horizontalIndex(width, clamp(Math.floor(u), 0, width - 1), clamp(row, 0, height)),
    };
  }
  return {
    axis: 'vertical',
    index: verticalIndex(width, clamp(column, 0, width), clamp(Math.floor(v), 0, height - 1)),
  };
}

function along(from: Point, to: Point, cellPx: number): Point[] {
  const steps = Math.max(1, Math.ceil((Math.hypot(to.x - from.x, to.y - from.y) / cellPx) * 4));
  return Array.from({ length: steps + 1 }, (_, step) => ({
    x: from.x + ((to.x - from.x) * step) / steps,
    y: from.y + ((to.y - from.y) * step) / steps,
  }));
}

export const AXIS_RATIO = 1.5;

export function dominantAxis(from: Point, to: Point): EdgeAddress['axis'] | null {
  const across = Math.abs(to.x - from.x);
  const down = Math.abs(to.y - from.y);
  if (across > down * AXIS_RATIO) return 'horizontal';
  return down > across * AXIS_RATIO ? 'vertical' : null;
}

/**
 * No repeats in a row. A movement with no clear axis grabs none, so a diagonal leaves no staircase
 * of loose edges.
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
  // Stryker disable next-line ConditionalExpression: equivalent, with no axis the loop below matches no edge anyway
  if (only === null) return [];
  const run: EdgeAddress[] = [];
  for (const point of along(from, to, layout.cellPx)) {
    const edge = snapToEdge(point, layout, tolerance, only);
    if (edge && (only === undefined || edge.axis === only) && edge.index !== run.at(-1)?.index) {
      run.push(edge);
    }
  }
  return run;
}

export function cellAt(point: Point, layout: Layout): Cell | null {
  const x = Math.floor(point.x / layout.cellPx);
  const y = Math.floor(point.y / layout.cellPx);
  return x >= 0 && y >= 0 && x < layout.width && y < layout.height ? { x, y } : null;
}

export function cellsAlong(from: Point, to: Point, layout: Layout): Cell[] {
  const run: Cell[] = [];
  for (const point of along(from, to, layout.cellPx)) {
    const cell = cellAt(point, layout);
    const last = run.at(-1);
    if (cell && (last?.x !== cell.x || last.y !== cell.y)) run.push(cell);
  }
  return run;
}

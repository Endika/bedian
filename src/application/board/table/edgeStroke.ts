import type { EdgeAddress } from '../../../domain/board/edges';
import {
  dominantAxis,
  edgesAlong,
  type Layout,
  type Point,
  snapToEdge,
  snapTolerance,
} from '../editor/snapToEdge';
import { edgeKey } from './edgeEditing';

/** How far, in cells, a stroke must go before its direction is read. */
const AXIS_LOCK_CELLS = 0.5;

/** The edges a pointer has taken since it came down, and the axis its drag settled on once its direction was clear. */
export type EdgeStroke = {
  origin: Point;
  last: Point;
  axis: EdgeAddress['axis'] | null;
  run: readonly EdgeAddress[];
};

/** The run with the edges added that it does not have yet. */
function grown(run: readonly EdgeAddress[], taken: readonly EdgeAddress[]): EdgeAddress[] {
  const known = new Set(run.map(edgeKey));
  return [...run, ...taken.filter((edge) => !known.has(edgeKey(edge)))];
}

/** A stroke that begins at the point, with the edge under it if there is one. */
export function startStroke(point: Point, layout: Layout): EdgeStroke {
  const edge = snapToEdge(point, layout, snapTolerance(layout.cellPx));
  return { origin: point, last: point, axis: null, run: edge ? [edge] : [] };
}

/**
 * The stroke after the pointer reaches the point. Until the drag has gone half a cell in a clear
 * direction it takes nothing more; then it keeps to that axis, and the edge it took at the start is
 * replaced by the ones along the line it settled on, so a drag along a wall is a straight run.
 */
export function extendStroke(stroke: EdgeStroke, point: Point, layout: Layout): EdgeStroke {
  const tolerance = snapTolerance(layout.cellPx);
  if (stroke.axis !== null) {
    const taken = edgesAlong(stroke.last, point, layout, tolerance, stroke.axis);
    return { ...stroke, last: point, run: grown(stroke.run, taken) };
  }
  const far = Math.hypot(point.x - stroke.origin.x, point.y - stroke.origin.y);
  const axis = far < layout.cellPx * AXIS_LOCK_CELLS ? null : dominantAxis(stroke.origin, point);
  if (axis === null) return { ...stroke, last: point };
  return {
    ...stroke,
    axis,
    last: point,
    run: edgesAlong(stroke.origin, point, layout, tolerance, axis),
  };
}

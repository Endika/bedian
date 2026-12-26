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

const AXIS_LOCK_CELLS = 0.5;

/** `axis` settles once the direction is clear. */
export type EdgeStroke = {
  origin: Point;
  last: Point;
  axis: EdgeAddress['axis'] | null;
  run: readonly EdgeAddress[];
};

function grown(run: readonly EdgeAddress[], taken: readonly EdgeAddress[]): EdgeAddress[] {
  const known = new Set(run.map(edgeKey));
  return [...run, ...taken.filter((edge) => !known.has(edgeKey(edge)))];
}

export function startStroke(point: Point, layout: Layout): EdgeStroke {
  const edge = snapToEdge(point, layout, snapTolerance(layout.cellPx));
  return { origin: point, last: point, axis: null, run: edge ? [edge] : [] };
}

/**
 * After half a cell in a clear direction it keeps that axis and replaces the first edge, so a drag
 * along a wall is straight.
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

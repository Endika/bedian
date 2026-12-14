import type { Cell } from '../../../domain/board/edges';
import type { Point } from '../editor/snapToEdge';
import type { View } from '../editor/viewport';

/** The cell under a point given in map pixels, whose origin is the top left corner of the map. */
export const cellOfPoint = (point: Point, cellPx: number): Cell => ({
  x: Math.floor(point.x / cellPx),
  y: Math.floor(point.y / cellPx),
});

/** The cell under a point of the screen, whose frame has its corner at `origin`, as the map is seen; it may lie off the map. */
export const cellUnder = (view: View, origin: Point, point: Point): Cell =>
  cellOfPoint({ x: point.x - origin.x - view.x, y: point.y - origin.y - view.y }, view.cellPx);

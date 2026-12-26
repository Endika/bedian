import type { Cell } from '../../../domain/board/edges';
import type { Point } from '../editor/snapToEdge';
import type { View } from '../editor/viewport';

export const cellOfPoint = (point: Point, cellPx: number): Cell => ({
  x: Math.floor(point.x / cellPx),
  y: Math.floor(point.y / cellPx),
});

export const cellUnder = (view: View, origin: Point, point: Point): Cell =>
  cellOfPoint({ x: point.x - origin.x - view.x, y: point.y - origin.y - view.y }, view.cellPx);

export function cellAtCenter(
  view: View,
  screen: { width: number; height: number },
  map: { width: number; height: number },
): Cell {
  const middle = cellOfPoint(
    { x: screen.width / 2 - view.x, y: screen.height / 2 - view.y },
    view.cellPx,
  );
  return {
    x: Math.min(Math.max(middle.x, 0), map.width - 1),
    y: Math.min(Math.max(middle.y, 0), map.height - 1),
  };
}

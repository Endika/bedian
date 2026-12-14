import { edgeAt } from '../../../domain/board/doors';
import { type EdgeAddress, horizontalCount, verticalCount } from '../../../domain/board/edges';
import type { GridMap } from '../../../domain/board/GridMap';
import type { Point } from '../editor/snapToEdge';
import { edgeSegment } from './edgeSegment';
import type { NearDoor } from './nearDoors';

/** How near a touch must land to a door, in cells, to be for it. */
export const DOOR_REACH = 0.3;

/**
 * The door a touch lands on, with its state: the nearest door edge within `DOOR_REACH` cells of the point, given in
 * map pixels at `cellPx` pixels a cell. Walls and secret doors are not doors to touch.
 */
export function doorAtPoint(
  map: GridMap,
  point: Point,
  cellPx: number,
): Pick<NearDoor, 'edge' | 'state'> | null {
  const at = { x: point.x / cellPx, y: point.y / cellPx };
  let nearest: Pick<NearDoor, 'edge' | 'state'> | null = null;
  let nearestDistance = DOOR_REACH;
  const scan = (axis: EdgeAddress['axis'], count: number) => {
    for (let index = 0; index < count; index++) {
      const edge = edgeAt(map, { axis, index });
      if (edge?.kind !== 'door') continue;
      const { x1, y1, x2, y2 } = edgeSegment(map.width, { axis, index });
      const beyondX = Math.max(x1 - at.x, 0, at.x - x2);
      const beyondY = Math.max(y1 - at.y, 0, at.y - y2);
      const distance = Math.hypot(beyondX, beyondY);
      if (distance > nearestDistance) continue;
      nearest = { edge: { axis, index }, state: edge.state };
      nearestDistance = distance;
    }
  };
  scan('horizontal', horizontalCount(map.width, map.height));
  scan('vertical', verticalCount(map.width, map.height));
  return nearest;
}

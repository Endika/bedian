import type { EdgeAddress } from '../../../domain/board/edges';
import type { GridMap } from '../../../domain/board/GridMap';
import type { Point } from '../editor/snapToEdge';
import { edgeSegment } from './edgeSegment';
import type { NearDoor } from './nearDoors';

const DOOR_REACH = 0.3;

/**
 * `point` in map pixels. Walls are not touchable, nor secret doors unless `withSecret` (game
 * master).
 */
export function doorAtPoint(
  map: GridMap,
  point: Point,
  cellPx: number,
  withSecret = false,
): Pick<NearDoor, 'edge' | 'state' | 'secret'> | null {
  const at = { x: point.x / cellPx, y: point.y / cellPx };
  let nearest: Pick<NearDoor, 'edge' | 'state' | 'secret'> | null = null;
  let nearestDistance = DOOR_REACH;
  const scan = (axis: EdgeAddress['axis']) => {
    for (const [index, edge] of map.edges[axis].entries()) {
      const secret = edge.kind === 'secretDoor';
      if (!(edge.kind === 'door' || (secret && withSecret))) continue;
      const { x1, y1, x2, y2 } = edgeSegment(map.width, { axis, index });
      const beyondX = Math.max(x1 - at.x, 0, at.x - x2);
      const beyondY = Math.max(y1 - at.y, 0, at.y - y2);
      const distance = Math.hypot(beyondX, beyondY);
      if (distance > nearestDistance) continue;
      nearest = { edge: { axis, index }, state: edge.state, secret };
      nearestDistance = distance;
    }
  };
  scan('horizontal');
  scan('vertical');
  return nearest;
}

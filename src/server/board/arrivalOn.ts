import { planArrival } from '../../domain/board/arrivalPlan';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { Cell } from '../../domain/board/edges';
import { entranceOf } from '../../domain/board/entrance';
import { clampCorner, extentOf, type Formation } from '../../domain/board/formation';
import type { GridMap } from '../../domain/board/GridMap';
import type { PastePlan } from '../../domain/board/pastePlan';

/** Around `beside`, else the entrance, else the middle of the map. */
export function planArrivalOn(
  map: GridMap,
  formation: Formation,
  standing: readonly BoardToken[],
  beside?: Cell,
): PastePlan {
  const { width, height } = extentOf(formation);
  const around = beside ?? entranceOf(map) ?? undefined;
  const corner = around
    ? { x: around.x - Math.floor(width / 2), y: around.y - Math.floor(height / 2) }
    : { x: Math.floor((map.width - width) / 2), y: Math.floor((map.height - height) / 2) };
  return planArrival(formation, clampCorner(corner, formation, map), map, standing, around);
}

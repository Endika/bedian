// Generated from src/server/board/arrivalAtCentre.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { planArrival } from '../../domain/board/arrivalPlan.ts';
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { clampCorner, extentOf, type Formation } from '../../domain/board/formation.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { PastePlan } from '../../domain/board/pastePlan.ts';

/**
 * Where a group arrives on a map: its formation centred on the map as far as it fits, then on ground a
 * creature can stand on and in one walkable region, around the tokens that already stand there (`planArrival`).
 * With `beside`, it arrives around that cell and not around the middle of the map.
 */
export function planArrivalAtCentre(
  formation: Formation,
  map: GridMap,
  standing: readonly BoardToken[],
  beside?: Cell,
): PastePlan {
  const { width, height } = extentOf(formation);
  const corner = clampCorner(
    beside ?? {
      x: Math.floor((map.width - width) / 2),
      y: Math.floor((map.height - height) / 2),
    },
    formation,
    map,
  );
  return planArrival(formation, corner, map, standing);
}

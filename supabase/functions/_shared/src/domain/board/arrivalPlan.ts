// Generated from src/domain/board/arrivalPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import { refusalToPlace } from './footprint.ts';
import type { Formation } from './formation.ts';
import { FOOTPRINT_OF, type GridMap, type MapToken } from './GridMap.ts';
import { openGroundOf } from './openGround.ts';
import type { PastePlan, PasteSpot } from './pastePlan.ts';
import { regionsOf } from './regions.ts';

type Occupant = Pick<MapToken, 'x' | 'y' | 'size'>;

function regionsNearest(
  map: GridMap,
  regions: readonly (readonly number[])[],
  point: Cell,
): number[] {
  const nearest = regions.map((cells) =>
    Math.min(
      ...cells.map(
        (cell) =>
          ((cell % map.width) + 0.5 - point.x) ** 2 +
          (Math.floor(cell / map.width) + 0.5 - point.y) ** 2,
      ),
    ),
  );
  // Sort is stable, so equally near regions keep their scan order.
  return [...regions.keys()].sort((a, b) => (nearest[a] as number) - (nearest[b] as number));
}

/**
 * Puts the whole formation on standable ground of a single region: the first with room for all,
 * nearest to `around` (default: the middle) first. Tokens whose place by `corner` is free there
 * keep it; the others take the nearest cell, in formation order.
 */
export function planArrival(
  formation: Formation,
  corner: Cell,
  map: GridMap,
  others: readonly Occupant[],
  around?: Cell,
): PastePlan {
  const ground = openGroundOf(map);
  const regions = regionsOf(map, ground);
  const regionOf = new Map(regions.flatMap((cells, number) => cells.map((cell) => [cell, number])));
  const slots = formation.map((token) => ({
    token,
    size: FOOTPRINT_OF[token.category],
    wanted: { x: corner.x + token.dx, y: corner.y + token.dy },
  }));
  const point = around
    ? { x: around.x + 0.5, y: around.y + 0.5 }
    : { x: map.width / 2, y: map.height / 2 };
  for (const region of regionsNearest(map, regions, point)) {
    const stands = (taken: readonly Occupant[], size: number, at: Cell): boolean =>
      refusalToPlace(map, taken, size, at) === null &&
      regionOf.get(at.y * map.width + at.x) === region &&
      ground(size, at.x, at.y);
    const fits = slots.map((slot) => stands(others, slot.size, slot.wanted));
    const taken: Occupant[] = [
      ...others,
      ...slots
        .filter((_, index) => fits[index])
        .map((slot) => ({ ...slot.wanted, size: slot.size })),
    ];
    const spots: PasteSpot[] = [];
    for (const [index, slot] of slots.entries()) {
      if (fits[index]) {
        spots.push({ token: slot.token, at: slot.wanted, moved: false });
        continue;
      }
      const at = nearestStanding(map, slot.wanted, (cell) => stands(taken, slot.size, cell));
      if (!at) break;
      taken.push({ ...at, size: slot.size });
      spots.push({ token: slot.token, at, moved: true });
    }
    if (spots.length === slots.length) {
      return { ok: true, spots, moved: fits.filter((fit) => !fit).length };
    }
  }
  return { ok: false, reason: 'no_room' };
}

/** The topmost and leftmost of equals. */
function nearestStanding(map: GridMap, wanted: Cell, stands: (cell: Cell) => boolean): Cell | null {
  let best: Cell | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const y of Array.from({ length: map.height }, (_, row) => row)) {
    for (const x of Array.from({ length: map.width }, (_, column) => column)) {
      const distance = (x - wanted.x) ** 2 + (y - wanted.y) ** 2;
      if (distance < bestDistance && stands({ x, y })) {
        best = { x, y };
        bestDistance = distance;
      }
    }
  }
  return best;
}

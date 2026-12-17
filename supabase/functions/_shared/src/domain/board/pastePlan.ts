// Generated from src/domain/board/pastePlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import { refusalToPlace } from './footprint.ts';
import type { Formation, FormationToken } from './formation.ts';
import { FOOTPRINT_OF, type GridMap, type MapToken } from './GridMap.ts';

type Occupant = Pick<MapToken, 'x' | 'y' | 'size'>;

/**
 * The free cell nearest to `wanted` for a square of `size` cells to stand on: the cell itself if it is
 * free, then ever wider rings around it, the closest cell of each ring, the topmost and leftmost of
 * equals. A `wanted` off the map counts as the nearest cell where the square lies on it. Null when
 * there is no room for the square anywhere.
 */
export function nearestFreeCell(
  map: GridMap,
  taken: readonly Occupant[],
  size: number,
  wanted: Cell,
): Cell | null {
  const origin = {
    x: Math.max(0, Math.min(wanted.x, map.width - size)),
    y: Math.max(0, Math.min(wanted.y, map.height - size)),
  };
  const radii = Array.from({ length: Math.max(map.width, map.height) }, (_, radius) => radius);
  for (const radius of radii) {
    let best: Cell | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let y = origin.y - radius; y <= origin.y + radius; y++) {
      for (let x = origin.x - radius; x <= origin.x + radius; x++) {
        // Stryker disable next-line EqualityOperator,ConditionalExpression: the cells inside the ring were refused by the rings before it, so the test only saves visiting them
        const onRing = Math.max(Math.abs(x - origin.x), Math.abs(y - origin.y)) === radius;
        const distance = (x - origin.x) ** 2 + (y - origin.y) ** 2;
        if (
          onRing &&
          distance < bestDistance &&
          refusalToPlace(map, taken, size, { x, y }) === null
        ) {
          best = { x, y };
          bestDistance = distance;
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/** A token of the formation on the cell it will take, and whether it is not the cell the formation asked for. */
export type PasteSpot = { token: FormationToken; at: Cell; moved: boolean };

export type PastePlan =
  | { ok: true; spots: PasteSpot[]; moved: number }
  | { ok: false; reason: 'no_room' };

/**
 * Where each token of a formation goes when its corner is put on `corner`: where the formation has it,
 * and for every token whose place is off the map or taken by a token of the board, the free cell
 * nearest to it. The tokens that fit keep their places whatever the others do; the others are placed
 * after them, in the order of the formation. The spots come in the order of the formation. With no
 * room for one of them there is no plan.
 */
export function planPaste(
  formation: Formation,
  corner: Cell,
  map: GridMap,
  others: readonly Occupant[],
): PastePlan {
  const slots = formation.map((token) => ({
    token,
    size: FOOTPRINT_OF[token.category],
    wanted: { x: corner.x + token.dx, y: corner.y + token.dy },
  }));
  const fits = slots.map((slot) => refusalToPlace(map, others, slot.size, slot.wanted) === null);
  const taken: Occupant[] = [
    ...others,
    ...slots.filter((_, index) => fits[index]).map((slot) => ({ ...slot.wanted, size: slot.size })),
  ];
  const spots: PasteSpot[] = [];
  for (const [index, slot] of slots.entries()) {
    if (fits[index]) {
      spots.push({ token: slot.token, at: slot.wanted, moved: false });
      continue;
    }
    const at = nearestFreeCell(map, taken, slot.size, slot.wanted);
    if (!at) return { ok: false, reason: 'no_room' };
    taken.push({ ...at, size: slot.size });
    spots.push({ token: slot.token, at, moved: true });
  }
  return { ok: true, spots, moved: fits.filter((fit) => !fit).length };
}

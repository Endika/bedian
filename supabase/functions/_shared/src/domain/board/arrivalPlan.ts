// Generated from src/domain/board/arrivalPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import { horizontalIndex, verticalIndex } from './edges.ts';
import { refusalToPlace } from './footprint.ts';
import type { Formation } from './formation.ts';
import { FOOTPRINT_OF, type GridMap, type MapToken } from './GridMap.ts';
import { blocks } from './moveStep.ts';
import { type OpenGround, openGroundOf } from './openGround.ts';
import type { PastePlan, PasteSpot } from './pastePlan.ts';

type Occupant = Pick<MapToken, 'x' | 'y' | 'size'>;

const NO_REGION = -1;

/**
 * The walkable region of every cell, as `y * width + x`: a number for the cells a creature can stand on,
 * the same for the cells that can reach each other by steps along the four sides that no wall, window,
 * secret door or shut door stops, and `NO_REGION` for the rest.
 */
function regionsOf(map: GridMap, ground: OpenGround): Int32Array {
  const { width, height } = map;
  const regions = new Int32Array(width * height).fill(NO_REGION);
  const standable = (x: number, y: number): boolean => ground(1, x, y);
  const open = (edges: readonly { kind: string }[], index: number): boolean =>
    !blocks(edges[index] as Parameters<typeof blocks>[0]);
  let count = 0;
  for (let start = 0; start < regions.length; start++) {
    if (regions[start] !== NO_REGION || !standable(start % width, Math.floor(start / width))) {
      continue;
    }
    regions[start] = count;
    const pending = [start];
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      const x = next % width;
      const y = Math.floor(next / width);
      const around: [number, number, boolean][] = [
        [x + 1, y, x + 1 < width && open(map.edges.vertical, verticalIndex(width, x + 1, y))],
        [x - 1, y, x > 0 && open(map.edges.vertical, verticalIndex(width, x, y))],
        [x, y + 1, y + 1 < height && open(map.edges.horizontal, horizontalIndex(width, x, y + 1))],
        [x, y - 1, y > 0 && open(map.edges.horizontal, horizontalIndex(width, x, y))],
      ];
      for (const [nx, ny, passes] of around) {
        const index = ny * width + nx;
        if (passes && regions[index] === NO_REGION && standable(nx, ny)) {
          regions[index] = count;
          pending.push(index);
        }
      }
    }
    count++;
  }
  return regions;
}

/** The regions that have a cell, nearest first by the cell of each that lies nearest to the middle of the map, then by scan order. */
function regionsByCentre(map: GridMap, regions: Int32Array): number[] {
  const nearest = new Map<number, number>();
  for (const [index, region] of regions.entries()) {
    if (region === NO_REGION) continue;
    const distance =
      ((index % map.width) + 0.5 - map.width / 2) ** 2 +
      (Math.floor(index / map.width) + 0.5 - map.height / 2) ** 2;
    if (distance < (nearest.get(region) ?? Number.POSITIVE_INFINITY)) {
      nearest.set(region, distance);
    }
  }
  return [...nearest.entries()]
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
    .map(([region]) => region);
}

/**
 * Where each token of a formation goes on a board whose party has just arrived: every token on ground a
 * creature can stand on (`openGroundOf`), and all of them in one walkable region, the first of the map,
 * counting from the one nearest to its middle, that has room for all. The tokens whose place by the
 * formation (its corner on `corner`) is a free cell of that region keep it, and the others take the cell
 * of the region nearest to it, in the order of the formation. The spots come in the order of the formation.
 * With no region that has room for all of them there is no plan.
 */
export function planArrival(
  formation: Formation,
  corner: Cell,
  map: GridMap,
  others: readonly Occupant[],
): PastePlan {
  const ground = openGroundOf(map);
  const regions = regionsOf(map, ground);
  const slots = formation.map((token) => ({
    token,
    size: FOOTPRINT_OF[token.category],
    wanted: { x: corner.x + token.dx, y: corner.y + token.dy },
  }));
  for (const region of regionsByCentre(map, regions)) {
    const stands = (taken: readonly Occupant[], size: number, at: Cell): boolean =>
      refusalToPlace(map, taken, size, at) === null &&
      regions[at.y * map.width + at.x] === region &&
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
      const at = nearestStanding(map, slot.size, slot.wanted, (cell) =>
        stands(taken, slot.size, cell),
      );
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

/** The cell nearest to `wanted` that `stands`, the topmost and leftmost of equals, or null when there is none. */
function nearestStanding(
  map: GridMap,
  size: number,
  wanted: Cell,
  stands: (cell: Cell) => boolean,
): Cell | null {
  let best: Cell | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let y = 0; y + size <= map.height; y++) {
    for (let x = 0; x + size <= map.width; x++) {
      const distance = (x - wanted.x) ** 2 + (y - wanted.y) ** 2;
      if (distance < bestDistance && stands({ x, y })) {
        best = { x, y };
        bestDistance = distance;
      }
    }
  }
  return best;
}

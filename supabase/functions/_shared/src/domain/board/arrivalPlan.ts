// Generated from src/domain/board/arrivalPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type Cell, horizontalIndex, verticalIndex } from './edges.ts';
import { refusalToPlace } from './footprint.ts';
import type { Formation } from './formation.ts';
import { type Edge, FOOTPRINT_OF, type GridMap, type MapToken } from './GridMap.ts';
import { blocks } from './moveStep.ts';
import { type OpenGround, openGroundOf } from './openGround.ts';
import type { PastePlan, PasteSpot } from './pastePlan.ts';

type Occupant = Pick<MapToken, 'x' | 'y' | 'size'>;

const NO_REGION = -1;

/**
 * The walkable regions of the map, each as the cells it holds (indices `y * width + x`): the cells a
 * creature can stand on that reach each other by steps along the four sides that no wall, window, secret
 * door or shut door stops. The regions come in the order of their first cell, row by row.
 */
function regionsOf(map: GridMap, ground: OpenGround): number[][] {
  const { width } = map;
  const labels = new Int32Array(width * map.height).fill(NO_REGION);
  const regions: number[][] = [];
  const open = (edge: Edge | undefined): boolean => !blocks(edge as Edge);
  for (const start of labels.keys()) {
    if (labels[start] !== NO_REGION || !ground(1, start % width, Math.floor(start / width))) {
      continue;
    }
    const cells = [start];
    labels[start] = regions.length;
    for (const cell of cells) {
      const x = cell % width;
      const y = Math.floor(cell / width);
      // Above or below the map there is no cell to label; at the sides the row would wrap to the next or the last one.
      const around: [number, number, Edge | undefined][] = [
        [x + 1, y, x + 1 < width ? map.edges.vertical[verticalIndex(width, x + 1, y)] : undefined],
        [x - 1, y, x > 0 ? map.edges.vertical[verticalIndex(width, x, y)] : undefined],
        [x, y + 1, map.edges.horizontal[horizontalIndex(width, x, y + 1)]],
        [x, y - 1, map.edges.horizontal[horizontalIndex(width, x, y)]],
      ];
      for (const [nx, ny, edge] of around) {
        const index = ny * width + nx;
        if (edge !== undefined && open(edge) && labels[index] === NO_REGION && ground(1, nx, ny)) {
          labels[index] = regions.length;
          cells.push(index);
        }
      }
    }
    regions.push(cells);
  }
  return regions;
}

/** The numbers of the regions, nearest first by the cell of each that lies nearest to the middle of the map, then by scan order. */
function regionsByCentre(map: GridMap, regions: readonly (readonly number[])[]): number[] {
  const nearest = regions.map((cells) =>
    Math.min(
      ...cells.map(
        (cell) =>
          ((cell % map.width) + 0.5 - map.width / 2) ** 2 +
          (Math.floor(cell / map.width) + 0.5 - map.height / 2) ** 2,
      ),
    ),
  );
  // Array sort is stable, so regions as near as each other keep their scan order.
  return [...regions.keys()].sort((a, b) => (nearest[a] as number) - (nearest[b] as number));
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
  const regionOf = new Map(regions.flatMap((cells, number) => cells.map((cell) => [cell, number])));
  const slots = formation.map((token) => ({
    token,
    size: FOOTPRINT_OF[token.category],
    wanted: { x: corner.x + token.dx, y: corner.y + token.dy },
  }));
  for (const region of regionsByCentre(map, regions)) {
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

/** The cell nearest to `wanted` that `stands`, the topmost and leftmost of equals, or null when there is none. */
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

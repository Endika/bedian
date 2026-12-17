// Generated from src/domain/board/encounter/placeFoes.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../BoardToken.ts';
import { footprintCells } from '../footprint.ts';
import {
  type Edge,
  FOOTPRINT_OF,
  type GridMap,
  type SizeCategory,
  type Terrain,
  type Zone,
} from '../GridMap.ts';

/** A foe to place: `label` is what the board shows and `name` the creature's own name. */
export type WantedFoe = { label: string; name: string; monsterId: string; category: SizeCategory };

export type PlacedFoe = WantedFoe & { x: number; y: number };

export type FoePlan = {
  placed: PlacedFoe[];
  /** The foes that found no room, in the order they were asked for. */
  left: WantedFoe[];
};

/** How many cells apart from the party a foe stands when there is room to keep that far. */
export const PARTY_CLEARANCE = 3;

const STANDABLE: ReadonlySet<Terrain> = new Set(['normal', 'difficult']);

const squash = (text: string): string =>
  // Stryker disable next-line MethodExpression: equivalent, both names are folded the same way, so upper or lower case compare alike
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The cells of the area zone named like the place, or null when the map has none or has several. */
function roomOf(map: GridMap, placeName: string): ReadonlySet<number> | null {
  const wanted = squash(placeName);
  if (wanted === '') return null;
  const rooms = map.zones.filter((zone) => zone.kind === 'area' && squash(zone.name) === wanted);
  return rooms.length === 1 ? new Set((rooms[0] as Zone).cells) : null;
}

/** Whether a square of `size` cells with its top left cell at (x, y) is open ground a creature can stand on, with no wall inside it. */
function isOpenGround(map: GridMap, size: number, x: number, y: number): boolean {
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const at = (y + dy) * map.width + x + dx;
      if (!STANDABLE.has(map.terrain[at] as Terrain) || map.diagonals[at] !== 'none') return false;
      const insideRight = dx < size - 1;
      const insideBelow = dy < size - 1;
      const right = map.edges.vertical[(y + dy) * (map.width + 1) + x + dx + 1] as Edge;
      const below = map.edges.horizontal[(y + dy + 1) * map.width + x + dx] as Edge;
      if ((insideRight && right.kind !== 'none') || (insideBelow && below.kind !== 'none')) {
        return false;
      }
    }
  }
  return true;
}

const key = (map: GridMap, x: number, y: number): number => y * map.width + x;

/**
 * Chooses the cells for the foes of an encounter, which stand hidden where the party has not yet been.
 * They go in the room of the map named like the place when there is exactly one, else on open ground; in
 * both they gather round the middle of that space, the biggest first, never on a wall, a diagonal wall,
 * impassable or watery ground, nor on a token of the board or a foe placed before. They keep
 * `PARTY_CLEARANCE` cells from the party where there is room to, and stand nearer when there is not.
 * What finds no room is returned in `left`, never dropped. Ties keep the order of the scan, so the foes
 * asked first and the cell nearest the top left corner come first (the sort is stable).
 */
export function placeFoes(
  map: GridMap,
  tokens: readonly Pick<BoardToken, 'x' | 'y' | 'size' | 'side'>[],
  wanted: readonly WantedFoe[],
  placeName: string,
): FoePlan {
  const room = roomOf(map, placeName);
  const taken = new Set(tokens.flatMap(footprintCells).map(({ x, y }) => key(map, x, y)));
  const watchers = tokens.filter(({ side }) => side === 'party');
  const nearParty = (x: number, y: number): boolean =>
    watchers.some(
      (token) =>
        x >= token.x - PARTY_CLEARANCE &&
        x < token.x + token.size + PARTY_CLEARANCE &&
        y >= token.y - PARTY_CLEARANCE &&
        y < token.y + token.size + PARTY_CLEARANCE,
    );
  const middle = middleOf(map, room);
  const order = wanted
    .map((foe, index) => ({ foe, index }))
    .sort((a, b) => FOOTPRINT_OF[b.foe.category] - FOOTPRINT_OF[a.foe.category]);

  const placed = new Map<number, PlacedFoe>();
  for (const { foe, index } of order) {
    const size = FOOTPRINT_OF[foe.category];
    const fits: { x: number; y: number; far: boolean; distance: number }[] = [];
    // Stryker disable next-line ArithmeticOperator: equivalent, a square below the map has no ground under it, so it is never open
    for (let y = 0; y + size <= map.height; y++) {
      for (let x = 0; x + size <= map.width; x++) {
        const covered = footprintCells({ x, y, size });
        const cells = covered.map((cell) => key(map, cell.x, cell.y));
        if (cells.some((cell) => taken.has(cell) || (room !== null && !room.has(cell)))) continue;
        if (!isOpenGround(map, size, x, y)) continue;
        fits.push({
          x,
          y,
          far: !covered.some((cell) => nearParty(cell.x, cell.y)),
          distance: (x + size / 2 - middle.x) ** 2 + (y + size / 2 - middle.y) ** 2,
        });
      }
    }
    const best = fits.sort((a, b) => Number(b.far) - Number(a.far) || a.distance - b.distance)[0];
    if (!best) continue;
    for (const cell of footprintCells({ x: best.x, y: best.y, size })) {
      taken.add(key(map, cell.x, cell.y));
    }
    placed.set(index, { ...foe, x: best.x, y: best.y });
  }
  return {
    placed: wanted.flatMap((_, index) => placed.get(index) ?? []),
    left: wanted.filter((_, index) => !placed.has(index)),
  };
}

/** The centre of the room, or of the map when the place has no room. */
function middleOf(map: GridMap, room: ReadonlySet<number> | null): { x: number; y: number } {
  if (room === null) return { x: map.width / 2, y: map.height / 2 };
  const cells = [...room];
  const sum = cells.reduce(
    (total, cell) => ({
      x: total.x + (cell % map.width) + 0.5,
      y: total.y + Math.floor(cell / map.width) + 0.5,
    }),
    { x: 0, y: 0 },
  );
  return { x: sum.x / cells.length, y: sum.y / cells.length };
}

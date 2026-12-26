// Generated from src/domain/board/encounter/placePieces.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, MAX_PASTED_TOKENS } from '../BoardToken.ts';
import type { Cell } from '../edges.ts';
import { fitsAt, footprintCells } from '../footprint.ts';
import { FOOTPRINT_OF, type GridMap, type SizeCategory, type Zone } from '../GridMap.ts';
import { openGroundOf } from '../openGround.ts';
import { regionsOf } from '../regions.ts';

/** `label` is what the board shows, `name` its own name. A person has a null `monsterId`. */
export type WantedPiece = {
  label: string;
  name: string;
  monsterId: string | null;
  category: SizeCategory;
  portrait?: string;
};

export type PlacedPiece = WantedPiece & { x: number; y: number };

/** The walking speed of a Medium creature in the SRD. */
const PIECE_SPEED_FEET = 30;

/** Where foes lurk everybody stands hidden until the party finds them. */
export const pieceToken = (
  { label, monsterId, category, portrait, x, y }: PlacedPiece,
  foesLurk: boolean,
) => ({
  label,
  side: monsterId === null ? ('neutral' as const) : ('foe' as const),
  category,
  monsterId,
  ...(portrait && { portrait }),
  x,
  y,
  speedFeet: PIECE_SPEED_FEET,
  hidden: foesLurk,
});

export type PiecePlan = {
  placed: PlacedPiece[];
  left: WantedPiece[];
};

/** In cells; kept only when there is room. */
const PARTY_CLEARANCE = 3;

const squash = (text: string): string =>
  // Stryker disable next-line MethodExpression: equivalent, both names are folded the same way, so upper or lower case compare alike
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

function roomOf(map: GridMap, placeName: string): ReadonlySet<number> | null {
  const wanted = squash(placeName);
  if (wanted === '') return null;
  const rooms = map.zones.filter((zone) => zone.kind === 'area' && squash(zone.name) === wanted);
  return rooms.length === 1 ? new Set((rooms[0] as Zone).cells) : null;
}

const key = (map: GridMap, x: number, y: number): number => y * map.width + x;

type Standing = Pick<BoardToken, 'x' | 'y' | 'size' | 'side'>;

/**
 * Null `cells` means any of the map. `middle` is where pieces gather, `clearance` how far from the
 * party they keep.
 */
type Space = {
  cells: ReadonlySet<number> | null;
  middle: { x: number; y: number };
  clearance: number;
};

function spaceOfPlace(map: GridMap, placeName: string): Space {
  const cells = roomOf(map, placeName);
  return { cells, middle: middleOf(map, cells), clearance: PARTY_CLEARANCE };
}

/** The open ground reachable with no door to open, or null when the cell is not open ground. */
function regionAt(map: GridMap, { x, y }: Cell): ReadonlySet<number> | null {
  const region = regionsOf(map, openGroundOf(map)).find((cells) => cells.includes(key(map, x, y)));
  return region ? new Set(region) : null;
}

/** Stays on the same side of the walls and doors when `at` is open ground. */
export function roomNear(
  map: GridMap,
  tokens: readonly Standing[],
  category: SizeCategory,
  at: Cell,
): Cell | null {
  if (!fitsAt(map, 1, at)) return null;
  const half = FOOTPRINT_OF[category] / 2;
  const [found] = placePieces(map, tokens, [{ category }], {
    cells: regionAt(map, at),
    middle: { x: at.x + half, y: at.y + half },
    clearance: 0,
  }).placed;
  return found ? { x: found.x, y: found.y } : null;
}

/** Null when nobody of the party is on the board. */
function spaceOfParty(map: GridMap, tokens: readonly Standing[]): Space | null {
  const leader = tokens.find(({ side }) => side === 'party');
  if (!leader) return null;
  const cells = regionAt(map, leader);
  return cells
    ? {
        cells,
        middle: { x: leader.x + leader.size / 2, y: leader.y + leader.size / 2 },
        clearance: PARTY_CLEARANCE,
      }
    : null;
}

export type PlaceCast = {
  name: string;
  foes: readonly WantedPiece[];
  people: readonly WantedPiece[];
  foesLurk: boolean;
};

/**
 * Up to `MAX_PASTED_TOKENS`. People stand where the party can see and reach them, unless foes lurk
 * or there is no such room: then where the foes do.
 */
export function placeCast(
  map: GridMap,
  tokens: readonly Standing[],
  { name, foes, people, foesLurk }: PlaceCast,
): PiecePlan {
  const place = spaceOfPlace(map, name);
  const met = foesLurk ? null : spaceOfParty(map, tokens);
  const invited = people.slice(0, MAX_PASTED_TOKENS);
  const near = met ? placePieces(map, tokens, invited, met) : { placed: [], left: [...invited] };
  const standing = near.placed.map(asStanding);
  const rest = placePieces(
    map,
    [...tokens, ...standing],
    [...near.left, ...foes.slice(0, MAX_PASTED_TOKENS - invited.length)],
    place,
  );
  return {
    placed: [...near.placed, ...rest.placed],
    left: [
      ...rest.left,
      ...people.slice(invited.length),
      ...foes.slice(MAX_PASTED_TOKENS - invited.length),
    ],
  };
}

const asStanding = ({ x, y, category }: PlacedPiece): Standing => ({
  x,
  y,
  size: FOOTPRINT_OF[category],
  // Stryker disable next-line StringLiteral: equivalent, any side but that of the party is kept clear of alike
  side: 'neutral',
});

/**
 * Biggest first, round the middle, keeping clear of the party where there is room. What finds none
 * is returned in `left`, never dropped. Ties keep scan order (the sort is stable).
 */
function placePieces<Piece extends Pick<WantedPiece, 'category'>>(
  map: GridMap,
  tokens: readonly Standing[],
  wanted: readonly Piece[],
  { cells: room, middle, clearance }: Space,
): { placed: (Piece & Cell)[]; left: Piece[] } {
  const isOpenGround = openGroundOf(map);
  const taken = new Set(tokens.flatMap(footprintCells).map(({ x, y }) => key(map, x, y)));
  const watchers = tokens.filter(({ side }) => side === 'party');
  const nearParty = (x: number, y: number): boolean =>
    watchers.some(
      (token) =>
        x >= token.x - clearance &&
        x < token.x + token.size + clearance &&
        y >= token.y - clearance &&
        y < token.y + token.size + clearance,
    );
  const order = wanted
    .map((foe, index) => ({ foe, index }))
    .sort((a, b) => FOOTPRINT_OF[b.foe.category] - FOOTPRINT_OF[a.foe.category]);

  const placed = new Map<number, Piece & Cell>();
  for (const { foe, index } of order) {
    const size = FOOTPRINT_OF[foe.category];
    const fits: { x: number; y: number; far: boolean; distance: number }[] = [];
    // Stryker disable next-line ArithmeticOperator: equivalent, a square below the map has no ground under it, so it is never open
    for (let y = 0; y + size <= map.height; y++) {
      for (let x = 0; x + size <= map.width; x++) {
        const covered = footprintCells({ x, y, size });
        const cells = covered.map((cell) => key(map, cell.x, cell.y));
        if (cells.some((cell) => taken.has(cell) || (room !== null && !room.has(cell)))) continue;
        if (!isOpenGround(size, x, y)) continue;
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

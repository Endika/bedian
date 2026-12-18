// Generated from src/domain/board/moveStep.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Allegiance, MovementPolicy } from '../mechanics/MovementPolicy.ts';
import { type Cell, horizontalIndex, verticalIndex } from './edges.ts';
import { fitsAt } from './footprint.ts';
import type { Edge, GridMap, MapToken, Terrain } from './GridMap.ts';
import type { MoveReason } from './MoveError.ts';
import { propCellsWhere } from './props.ts';

/**
 * What the mover knows about the rest of the table. Secret doors stay walls for it: once the
 * party finds one, the map holds it as a plain door.
 */
export type MoveContext = {
  remainingFeet: number;
  allegiance: Allegiance;
  /** The side of each other token, by id; a token that is not here counts as hostile. */
  occupants: ReadonlyMap<string, Allegiance>;
};

export type StepResult = { ok: true; feet: number } | { ok: false; reason: MoveReason };

/** What a search needs to ask about steps over and over, with the answers it has worked out so far. */
export type MoveWorld = {
  map: GridMap;
  token: MapToken;
  policy: MovementPolicy;
  context: MoveContext;
  /** The cells, as indices `y * width + x`, that a prop with no way through covers. */
  solid: ReadonlySet<number>;
  /** The other token on each cell, by `y * width + x`. */
  owners: readonly (MapToken | undefined)[];
  /** The feet that a footprint with its top left cell on each cell costs; NaN until asked, infinity when it cannot be crossed. */
  anchorFeet: Float64Array;
  /** Whether each cell can be crossed at all: 0 until asked, 1 when it can, 2 when it cannot. */
  cellOpen: Uint8Array;
  /** Whether a footprint can shift one cell in each direction from each cell: 0 until asked, 1 when it can, 2 when it cannot. */
  shifts: Uint8Array;
};

export function buildWorld(
  map: GridMap,
  token: MapToken,
  policy: MovementPolicy,
  context: MoveContext,
): MoveWorld {
  const cellCount = map.width * map.height;
  const owners: (MapToken | undefined)[] = Array.from({ length: cellCount });
  for (const other of map.tokens) {
    if (other.id === token.id) continue;
    for (let y = other.y; y < other.y + other.size; y++) {
      for (let x = other.x; x < other.x + other.size; x++) owners[y * map.width + x] = other;
    }
  }
  return {
    map,
    token,
    policy,
    context,
    solid: propCellsWhere(map, 'blocksMove'),
    owners,
    anchorFeet: new Float64Array(cellCount).fill(Number.NaN),
    cellOpen: new Uint8Array(cellCount),
    shifts: new Uint8Array(cellCount * 4),
  };
}

/** Whether an edge stops a creature walking across it: a wall, a window, a secret door or a door that is not open. */
export const blocks = (edge: Edge): boolean =>
  edge.kind === 'wall' ||
  edge.kind === 'window' ||
  edge.kind === 'secretDoor' ||
  (edge.kind === 'door' && edge.state !== 'open');

/** Whether a one cell shift along one axis goes towards higher coordinates; `dx + dy` is 1 or -1. */
const isForward = (dx: number, dy: number): boolean => dx + dy === 1;

const blockedAt = (edges: readonly Edge[], index: number): boolean => blocks(edges[index] as Edge);

/**
 * Whether a token at `from` can shift one cell along one axis. Every edge that touches a cell it
 * newly covers, on the side of the cells it covers before or after, must be open: that is the edge
 * it crosses on each lane, and for a large token also the walls that would end up inside it.
 */
function shiftsFreely(world: MoveWorld, from: Cell, dx: number, dy: number): boolean {
  const { map, token } = world;
  const { size } = token;
  const forward = isForward(dx, dy);
  // Stryker disable next-line EqualityOperator: equivalent, the four directions only need four different slots
  const direction = dy === 0 ? (forward ? 0 : 1) : forward ? 2 : 3;
  const slot = (from.y * map.width + from.x) * 4 + direction;
  const known = world.shifts[slot] as number;
  if (known !== 0) return known === 1;
  let free = true;
  if (dy === 0) {
    const strip = forward ? from.x + size : from.x - 1;
    const crossed = forward ? strip : from.x;
    for (let lane = 0; lane < size && free; lane++) {
      const y = from.y + lane;
      free =
        !blockedAt(map.edges.vertical, verticalIndex(map.width, crossed, y)) &&
        (lane === 0 || !blockedAt(map.edges.horizontal, horizontalIndex(map.width, strip, y)));
    }
  } else {
    const strip = forward ? from.y + size : from.y - 1;
    const crossed = forward ? strip : from.y;
    for (let lane = 0; lane < size && free; lane++) {
      const x = from.x + lane;
      free =
        !blockedAt(map.edges.horizontal, horizontalIndex(map.width, x, crossed)) &&
        (lane === 0 || !blockedAt(map.edges.vertical, verticalIndex(map.width, x, strip)));
    }
  }
  world.shifts[slot] = free ? 1 : 2;
  return free;
}

/** A cell with a diagonal wall, or under a prop nobody can cross, is solid, as a pillar is: nobody stands or passes there. */
const terrainAt = (world: MoveWorld, x: number, y: number): Terrain => {
  const index = y * world.map.width + x;
  return world.map.diagonals[index] === 'none' && !world.solid.has(index)
    ? (world.map.terrain[index] as Terrain)
    : 'impassable';
};

function isOpen(world: MoveWorld, x: number, y: number): boolean {
  const index = y * world.map.width + x;
  if (world.cellOpen[index] === 0) {
    const open = world.policy.stepFeet([terrainAt(world, x, y)], world.map.cellFeet) !== null;
    world.cellOpen[index] = open ? 1 : 2;
  }
  return world.cellOpen[index] === 1;
}

/**
 * Whether the cells that a token newly covers when it shifts one cell along one axis from `from`
 * can all be crossed, leaving out those that `to` covers too (they are judged as the destination).
 */
function stripIsOpen(world: MoveWorld, from: Cell, dx: number, dy: number, to: Cell): boolean {
  const { size } = world.token;
  const forward = isForward(dx, dy);
  for (let lane = 0; lane < size; lane++) {
    const x = dy === 0 ? (forward ? from.x + size : from.x - 1) : from.x + lane;
    const y = dy === 0 ? from.y + lane : forward ? from.y + size : from.y - 1;
    const inDestination = x >= to.x && x < to.x + size && y >= to.y && y < to.y + size;
    if (!inDestination && !isOpen(world, x, y)) return false;
  }
  return true;
}

function footprintFeet(world: MoveWorld, to: Cell): number {
  const index = to.y * world.map.width + to.x;
  if (Number.isNaN(world.anchorFeet[index])) {
    const feet = world.policy.stepFeet(footprintTerrain(world, to), world.map.cellFeet);
    world.anchorFeet[index] = feet ?? Number.POSITIVE_INFINITY;
  }
  return world.anchorFeet[index] as number;
}

function footprintTerrain(world: MoveWorld, at: Cell): Terrain[] {
  const { size } = world.token;
  const terrains: Terrain[] = [];
  for (let y = at.y; y < at.y + size; y++) {
    for (let x = at.x; x < at.x + size; x++) terrains.push(terrainAt(world, x, y));
  }
  return terrains;
}

/** Whether a token could stop with its top left cell on `at`, a spot inside the map: the ground can be crossed and nobody is there. */
export function canStopAt(world: MoveWorld, at: Cell): boolean {
  if (footprintFeet(world, at) === Number.POSITIVE_INFINITY) return false;
  const { size } = world.token;
  for (let y = at.y; y < at.y + size; y++) {
    for (let x = at.x; x < at.x + size; x++) {
      if (world.owners[y * world.map.width + x] !== undefined) return false;
    }
  }
  return true;
}

/**
 * Whether a token can take one step from `from` (a spot it can be at) to `to`, and what it costs.
 * `isLast` is whether the token stops at `to`, where nobody may already be. A diagonal step is
 * refused as a cut corner when any edge around the corner blocks, or when the corner is filled by
 * terrain that cannot be crossed: a pillar, a tree or any other feature that fills its space.
 */
export function checkStep(world: MoveWorld, from: Cell, to: Cell, isLast: boolean): StepResult {
  const { map, token, policy, context } = world;
  const { size } = token;
  if (!fitsAt(map, size, to)) return { ok: false, reason: 'out_of_bounds' };
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return { ok: false, reason: 'not_adjacent' };

  if (dx === 0 || dy === 0) {
    if (!shiftsFreely(world, from, dx, dy)) return { ok: false, reason: 'blocked_by_wall' };
  } else {
    const viaX = { x: to.x, y: from.y };
    const viaY = { x: from.x, y: to.y };
    const clear =
      shiftsFreely(world, from, dx, 0) &&
      shiftsFreely(world, viaX, 0, dy) &&
      shiftsFreely(world, from, 0, dy) &&
      shiftsFreely(world, viaY, dx, 0) &&
      stripIsOpen(world, from, dx, 0, to) &&
      stripIsOpen(world, from, 0, dy, to);
    if (!clear) return { ok: false, reason: 'corner_cut' };
  }

  const terrainFeet = footprintFeet(world, to);
  if (terrainFeet === Number.POSITIVE_INFINITY) return { ok: false, reason: 'impassable_terrain' };

  let crowded = false;
  for (let y = to.y; y < to.y + size; y++) {
    for (let x = to.x; x < to.x + size; x++) {
      const other = world.owners[y * map.width + x];
      if (other === undefined) continue;
      if (isLast) return { ok: false, reason: 'occupied' };
      const hostile = context.occupants.get(other.id) !== context.allegiance;
      const crossing = policy.crossing(token.category, other.category, hostile);
      if (crossing === 'blocked') return { ok: false, reason: 'blocked_by_creature' };
      crowded ||= crossing === 'difficult';
    }
  }
  if (!crowded) return { ok: true, feet: terrainFeet };
  const slowed = policy.stepFeet([...footprintTerrain(world, to), 'difficult'], map.cellFeet);
  return { ok: true, feet: slowed as number };
}

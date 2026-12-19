// Generated from src/domain/ambient/planWalks.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, type BoardToken, looksForParty, toMapToken } from '../board/BoardToken.ts';
import type { Cell } from '../board/edges.ts';
import { findPath } from '../board/findPath.ts';
import type { GridMap, MapToken } from '../board/GridMap.ts';
import { validateMove } from '../board/validateMove.ts';
import type { MovementPolicy } from '../mechanics/MovementPolicy.ts';
import { seededRng } from '../shared/seededRng.ts';
import { seedOf } from '../shared/seedOf.ts';
import type { AmbientReaction, AmbientScript } from './AmbientScript.ts';
import { patrolCycle } from './patrolRoute.ts';

/** The most townsfolk that walk in one round. */
export const MAX_WALKERS = 40;

/** How close, in cells, someone of the party stops a character that greets, watches or calls the guards. */
export const STOP_DISTANCE = 2;

/** How close, in cells, someone of the party makes a character that flees run. */
export const FLEE_DISTANCE = 4;

const WANDER_TRIES = 4;
const FLEE_TRIES = 6;
const PATROL_TRIES = 4;
const STOPPED_BY_PARTY: readonly AmbientReaction[] = ['greet', 'watch', 'call_guards'];

/**
 * What a townsperson remembers: where a wanderer was placed, the cell its walk left it on, which tells whether
 * somebody else moved it since, and for a patrol the route it follows and the step of its round it walks to.
 */
export type WalkMemory = {
  tokenId: string;
  home: Cell;
  last: Cell;
  route: readonly Cell[] | null;
  leg: number;
};

export type WalkMove = { tokenId: string; to: Cell };

/** What to remember of a wanderer or a patrol: the place it wanders around, the cell it now stands on and the step it walks to. */
export type WalkPlace = { tokenId: string; home: Cell; last: Cell; leg: number };

export type WalkPlan = { moves: WalkMove[]; places: WalkPlace[] };

export type WalkInput = {
  /** The whole map; the tokens it holds are ignored. */
  map: GridMap;
  tokens: readonly BoardToken[];
  scripts: readonly AmbientScript[];
  memories: readonly WalkMemory[];
  /** The version of the board the tokens were read at: it seeds the dice and decides who walks first. */
  version: number;
  policy: MovementPolicy;
};

type Box = Pick<MapToken, 'x' | 'y' | 'size'>;

/** How many cells apart two squares are, in king moves: 1 when they touch, and nothing above 0 when they overlap. */
const gapBetween = (a: Box, b: Box): number =>
  Math.max(
    b.x - (a.x + a.size - 1),
    a.x - (b.x + b.size - 1),
    b.y - (a.y + a.size - 1),
    a.y - (b.y + b.size - 1),
  );

const sameCell = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;

const byId = (a: BoardToken, b: BoardToken): number => Number(a.id > b.id) - Number(a.id < b.id);

/** The walkers of the round: by id, from the one the version points at, no more than `MAX_WALKERS`. */
function turnOf(walkers: readonly BoardToken[], version: number): BoardToken[] {
  const first = version % walkers.length;
  return [...walkers.slice(first), ...walkers.slice(0, first)].slice(0, MAX_WALKERS);
}

/**
 * The walk of the townsfolk of a board for one round, by rule and with no model: who moves, to which cell, and
 * what each wanderer is to remember. It is pure: the same board, memories and version give the same plan.
 *
 * Only townsfolk the game master left in view walk: a hidden one is not due yet, and a token whose script the
 * library lacks stays where it is. They are planned one after the other, by id from the one the version points at,
 * each with the earlier ones already moved, so two never end on one cell, and no more than `MAX_WALKERS` in a
 * round. A walk is a route of `findPath`, so walls, closed doors, terrain and corners rule it, and it is cut
 * where the feet run out and taken back to the last cell where it may stop: it never opens a door nor ends on
 * another token.
 *
 * Whoever the party sees reacts first. One that flees runs, at its whole speed, from someone of the party within
 * `FLEE_DISTANCE` cells; one that greets, watches or calls the guards stands still with someone within
 * `STOP_DISTANCE`. Otherwise a wanderer rests half of the rounds and else walks, at half its speed, to a cell
 * within its radius of the place it was put; that place is where it stands when somebody else moved it. A patrol
 * walks its route at half its speed, point after point (`patrolCycle` says in which order), and carries on from
 * where it is if somebody else moved it; one without a route stays still, like whoever stays where it is.
 * A point it cannot reach is passed over, and a patrol looks at no more than `PATROL_TRIES` of them in a round.
 */
export function planWalks(input: WalkInput): WalkPlan {
  const { map, tokens, scripts, memories, version, policy } = input;
  const scriptOf = new Map<string | null, AmbientScript>(
    scripts.map((script) => [script.id, script]),
  );
  const memoryOf = new Map(memories.map((memory) => [memory.tokenId, memory]));
  const walkers = tokens
    .filter(
      (token) => token.side === 'ambient' && !token.hidden && scriptOf.has(token.ambientScript),
    )
    .sort(byId);
  const plan: WalkPlan = { moves: [], places: [] };
  if (walkers.length === 0) return plan;

  const standing = tokens.map(toMapToken);
  const slotOf = new Map(standing.map((token, index) => [token.id, index]));
  const world: GridMap = { ...map, tokens: standing };
  const occupants = new Map(tokens.map((token) => [token.id, allegianceOf(token.side)]));
  const party = tokens.filter(looksForParty);
  const nearestParty = (at: Box): number =>
    party.reduce(
      (nearest, member) => Math.min(nearest, gapBetween(at, member)),
      Number.POSITIVE_INFINITY,
    );

  /** The cell a token walking towards `goal` ends on with `feet` to walk, or null when it goes nowhere. */
  function walkToward(mover: MapToken, goal: Cell, feet: number): Cell | null {
    const context = { remainingFeet: feet, allegiance: allegianceOf('ambient'), occupants };
    const route = findPath(world, mover, goal, policy, context);
    if (route === null) return null;
    const { path } = route;
    for (let steps = path.length; steps > 0; steps--) {
      const walked = validateMove(world, mover, path.slice(0, steps), policy, context);
      if (walked.ok) return walked.end;
    }
    return null;
  }

  function flee(mover: MapToken, speedFeet: number): Cell | null {
    const near = nearestParty(mover);
    const reach = Math.floor(speedFeet / map.cellFeet);
    const goals: { at: Cell; gap: number }[] = [];
    for (
      let y = Math.max(0, mover.y - reach);
      y <= Math.min(map.height - mover.size, mover.y + reach);
      y++
    ) {
      for (
        let x = Math.max(0, mover.x - reach);
        x <= Math.min(map.width - mover.size, mover.x + reach);
        x++
      ) {
        goals.push({ at: { x, y }, gap: nearestParty({ x, y, size: mover.size }) });
      }
    }
    goals.sort((a, b) => b.gap - a.gap);
    for (const { at } of goals.slice(0, FLEE_TRIES)) {
      const end = walkToward(mover, at, speedFeet);
      if (end !== null && nearestParty({ ...mover, ...end }) > near) return end;
    }
    return null;
  }

  function wander(mover: MapToken, home: Cell, radius: number, speedFeet: number): Cell | null {
    const dice = seededRng(seedOf(`${mover.id}:${version}`));
    if (dice.nextInt(0, 1) === 0) return null;
    for (let attempt = 0; attempt < WANDER_TRIES; attempt++) {
      const goal = {
        x: home.x + dice.nextInt(-radius, radius),
        y: home.y + dice.nextInt(-radius, radius),
      };
      const end = walkToward(mover, goal, speedFeet / 2);
      if (end !== null) return end;
    }
    return null;
  }

  /** Walks a patrol towards the point of its round it is due to, and says the step it stands at afterwards. */
  function patrol(
    mover: MapToken,
    route: readonly Cell[],
    leg: number,
    speedFeet: number,
  ): { end: Cell | null; leg: number } {
    const cycle = patrolCycle(route);
    let step = leg % cycle.length;
    for (let looked = 0, tried = 0; looked < cycle.length && tried < PATROL_TRIES; looked++) {
      const goal = route[cycle[step] as number] as Cell;
      if (!sameCell(goal, mover)) {
        tried++;
        const end = walkToward(mover, goal, speedFeet / 2);
        if (end !== null)
          return { end, leg: sameCell(end, goal) ? (step + 1) % cycle.length : step };
      }
      step = (step + 1) % cycle.length;
    }
    return { end: null, leg: step };
  }

  for (const token of turnOf(walkers, version)) {
    const script = scriptOf.get(token.ambientScript) as AmbientScript;
    const index = slotOf.get(token.id) as number;
    const mover = standing[index] as MapToken;
    const memory = memoryOf.get(token.id);
    const home =
      memory !== undefined && sameCell(memory.last, mover)
        ? memory.home
        : { x: mover.x, y: mover.y };
    const seen = token.visibleToParty;
    const near = seen ? nearestParty(mover) : Number.POSITIVE_INFINITY;

    const route = memory?.route ?? null;
    const { behaviour } = script;
    let end: Cell | null = null;
    let leg = memory?.leg ?? 0;
    if (script.reaction === 'flee' && near <= FLEE_DISTANCE) {
      end = flee(mover, token.speedFeet);
    } else if (!(STOPPED_BY_PARTY.includes(script.reaction) && near <= STOP_DISTANCE)) {
      if (behaviour.kind === 'wander') {
        end = wander(mover, home, behaviour.radius, token.speedFeet);
      } else if (behaviour.kind === 'patrol' && route !== null) {
        ({ end, leg } = patrol(mover, route, leg, token.speedFeet));
      }
    }

    if (end !== null) {
      plan.moves.push({ tokenId: token.id, to: end });
      standing[index] = { ...mover, ...end };
    }
    if (behaviour.kind === 'wander' || (behaviour.kind === 'patrol' && route !== null)) {
      const last = end ?? { x: mover.x, y: mover.y };
      if (
        memory === undefined ||
        !sameCell(memory.home, home) ||
        !sameCell(memory.last, last) ||
        memory.leg !== leg
      ) {
        plan.places.push({ tokenId: token.id, home, last, leg });
      }
    }
  }
  return plan;
}

// Generated from src/server/combat/pushAway.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, toMapToken } from '../../domain/board/BoardToken.ts';
import { withOpenChasms } from '../../domain/board/chasm.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import { validateMove } from '../../domain/board/validateMove.ts';
import type { MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';

/** Whoever is pushed walks nothing: only what stops it counts. */
const PUSHED: MovementPolicy = {
  stepFeet: (terrains) => (terrains.includes('impassable') ? null : 0),
  // Stryker disable next-line ArrowFunction: equivalent, a single step looks for no way
  cheapestStepFeet: () => 0,
  // Stryker disable next-line ArrowFunction,StringLiteral: equivalent, a single step ends where it goes and crosses nobody
  crossing: () => 'blocked',
};

const SIDES = [-1, 0, 1];

const middle = ({ x, y, size }: BoardToken): Cell => ({ x: x + size / 2, y: y + size / 2 });

/** One cell further from who pushes, as straight as it can be; null when nothing gives way. */
export function pushAway(
  map: GridMap,
  tokens: readonly BoardToken[],
  from: BoardToken,
  pushed: BoardToken,
): Cell | null {
  const [mine, theirs] = [middle(from), middle(pushed)];
  const away = { x: Math.sign(theirs.x - mine.x), y: Math.sign(theirs.y - mine.y) };
  const bend = ({ x, y }: Cell) => (x - pushed.x - away.x) ** 2 + (y - pushed.y - away.y) ** 2;
  const board = { ...withOpenChasms(map), tokens: tokens.map(toMapToken) };
  // Stryker disable next-line StringLiteral: equivalent, sides only matter to cross somebody
  const context = { remainingFeet: 0, allegiance: 'foe', occupants: new Map() } as const;
  const further = SIDES.flatMap((y) => SIDES.map((x) => ({ x: pushed.x + x, y: pushed.y + y })))
    .filter((to) => distanceFeet(map, from, { ...pushed, ...to }) > distanceFeet(map, from, pushed))
    .sort((a, b) => bend(a) - bend(b));
  return (
    further.find((to) => validateMove(board, toMapToken(pushed), [to], PUSHED, context).ok) ?? null
  );
}

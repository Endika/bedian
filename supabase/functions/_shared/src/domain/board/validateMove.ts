// Generated from src/domain/board/validateMove.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { MovementPolicy } from '../mechanics/MovementPolicy.ts';
import type { Cell } from './edges.ts';
import { fitsAt } from './footprint.ts';
import type { GridMap, MapToken } from './GridMap.ts';
import { type MoveError, moveError } from './MoveError.ts';
import { buildWorld, checkStep, type MoveContext } from './moveStep.ts';

export type MoveResult = { ok: true; cost: number; end: Cell } | { ok: false; error: MoveError };

/**
 * Whether `token` can walk `path`, a list of top left cells that starts at the cell next to the
 * token's own and ends where it stops. A movement that is not a number counts as none left. An empty path is a move that costs nothing. Stops at the
 * first step that breaks a rule.
 */
export function validateMove(
  map: GridMap,
  token: MapToken,
  path: readonly Cell[],
  policy: MovementPolicy,
  context: MoveContext,
): MoveResult {
  let at: Cell = { x: token.x, y: token.y };
  if (!fitsAt(map, token.size, at)) return { ok: false, error: moveError('out_of_bounds', 0) };
  const world = buildWorld(map, token, policy, context);
  let cost = 0;
  for (const [step, to] of path.entries()) {
    const result = checkStep(world, at, to, step === path.length - 1);
    if (!result.ok) return { ok: false, error: moveError(result.reason, step) };
    cost += result.feet;
    if (!(cost <= context.remainingFeet)) return { ok: false, error: moveError('too_far', step) };
    at = to;
  }
  return { ok: true, cost, end: at };
}

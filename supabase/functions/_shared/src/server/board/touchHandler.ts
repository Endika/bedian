// Generated from src/server/board/touchHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { Sprung } from './moveTraps.ts';
import type { LoadedBoard } from './ports.ts';
import { createSetOff, type SetOffDeps } from './setOff.ts';

export type TouchReply =
  { ok: true; trap: Sprung | null } | { ok: false; error: 'out_of_reach' | 'unavailable' };

export type Touch = (board: LoadedBoard, token: BoardToken, at: Cell) => Promise<TouchReply>;

/** A hand on a cell sets off its trap as a step would, and the token stays where it is. */
export function createTouch(deps: SetOffDeps): Touch {
  const setOff = createSetOff(deps);
  return async (board, token, at) =>
    distanceFeet(board.map, token, { ...at, size: 1 }) > board.map.cellFeet
      ? { ok: false, error: 'out_of_reach' }
      : setOff(board, { ...token, size: 1 }, at);
}

import type { BoardToken } from '../../domain/board/BoardToken';
import { distanceFeet } from '../../domain/board/distance';
import type { Cell } from '../../domain/board/edges';
import type { Sprung } from './moveTraps';
import type { LoadedBoard } from './ports';
import { createSetOff, type SetOffDeps } from './setOff';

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

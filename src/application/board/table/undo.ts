import type { BoardToken } from '../../../domain/board/BoardToken';
import type { Cell } from '../../../domain/board/edges';
import type { MovementPolicy } from '../../../domain/mechanics/MovementPolicy';
import type { ViewAnswer } from '../BoardGateway';
import { boardErrorMessage } from '../boardMessages';
import { planMove } from './planMove';
import { refusalOf } from './tableActions';
import { ALREADY_BACK_MESSAGE } from './tableMessages';

export type LastMove = {
  tokenId: string;
  from: Cell;
  version: number;
};

export type UndoPlan =
  { ok: true; token: BoardToken; path: Cell[]; version: number } | { ok: false; message: string };

/**
 * Judged against the version after the move, so the server refuses it if the board changed since.
 */
export function planUndo(view: ViewAnswer, last: LastMove, policy: MovementPolicy): UndoPlan {
  const token = view.tokens.find((candidate) => candidate.id === last.tokenId);
  if (!token) return { ok: false, message: boardErrorMessage('token_not_found') };
  const plan = planMove(view, token, last.from, policy);
  if (plan.kind === 'stay') return { ok: false, message: ALREADY_BACK_MESSAGE };
  if (plan.kind !== 'go') return { ok: false, message: refusalOf(plan) };
  return { ok: true, token, path: plan.path, version: last.version };
}

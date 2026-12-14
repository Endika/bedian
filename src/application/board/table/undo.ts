import type { BoardToken } from '../../../domain/board/BoardToken';
import type { Cell } from '../../../domain/board/edges';
import type { MovementPolicy } from '../../../domain/mechanics/MovementPolicy';
import type { ViewAnswer } from '../BoardGateway';
import { boardFailureMessage } from '../boardMessages';
import { planMove } from './planMove';
import { refusalOf } from './tableActions';
import { ALREADY_BACK_MESSAGE } from './tableMessages';

/** The last move of the game master, as it was when the server accepted it: enough to send it back once. */
export type LastMove = {
  tokenId: string;
  /** The cell the token left. */
  from: Cell;
  /** The version of the board once the move was done: the walk back is judged against it. */
  version: number;
};

export type UndoPlan =
  | { ok: true; token: BoardToken; path: Cell[]; version: number }
  | { ok: false; message: string };

/**
 * The walk back to where the token was, over the board as it is now. It is judged against the version
 * after the move, so that if anyone has changed the board since, the server refuses it.
 */
export function planUndo(view: ViewAnswer, last: LastMove, policy: MovementPolicy): UndoPlan {
  const token = view.tokens.find((candidate) => candidate.id === last.tokenId);
  if (!token)
    return { ok: false, message: boardFailureMessage({ ok: false, error: 'token_not_found' }) };
  const plan = planMove(view, token, last.from, policy);
  if (plan.kind === 'stay') return { ok: false, message: ALREADY_BACK_MESSAGE };
  if (plan.kind !== 'go') return { ok: false, message: refusalOf(plan) };
  return { ok: true, token, path: plan.path, version: last.version };
}

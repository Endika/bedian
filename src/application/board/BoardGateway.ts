import type { BoardToken } from '../../domain/board/BoardToken';
import type { DoorAction } from '../../domain/board/doors';
import type { Cell, EdgeAddress } from '../../domain/board/edges';
import type { MoveReason } from '../../domain/board/MoveError';

export type BoardError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'not_your_token'
  | 'stale_version'
  | 'move_blocked'
  | 'too_far_from_door'
  | 'not_a_door'
  | 'door_locked'
  | 'network'
  | 'unknown';

/** A refused move says which rule it broke and at which step of the path, so the screen can mark it. */
export type BoardFailure =
  | { ok: false; error: BoardError }
  | { ok: false; error: 'move_refused'; reason: MoveReason; step: number };

export type BoardResult<T> = { ok: true; value: T } | BoardFailure;

export type MoveRequest = {
  boardId: string;
  tokenId: string;
  /** The cells to walk, next to the token's own first; the server checks every one. */
  path: readonly Cell[];
  /** The version of the board the screen is showing. */
  version: number;
};

/** The new version, what the move cost in feet, and the tokens the person may see. */
export type MoveAnswer = { version: number; cost: number; tokens: BoardToken[] };

export type DoorRequest = { boardId: string; edge: EdgeAddress; action: DoorAction };

export type DoorAnswer = { version: number; edge: EdgeAddress; state: 'open' | 'closed' };

/**
 * Moves happen on the server, never here: the screen shows the walk, sends it, and goes back to what
 * the server says if it refuses or if there is no connection. Nothing is applied beforehand.
 */
export type BoardGateway = {
  move(request: MoveRequest): Promise<BoardResult<MoveAnswer>>;
  door(request: DoorRequest): Promise<BoardResult<DoorAnswer>>;
};

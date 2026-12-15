// Generated from src/server/board/moveHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { allegianceOf, isShownToPlayers, toMapToken } from '../../domain/board/BoardToken.ts';
import type { MoveReason } from '../../domain/board/MoveError.ts';
import { validateMove } from '../../domain/board/validateMove.ts';
import type { Allegiance, MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { parseMoveBody } from './boardBody.ts';
import { tokensFor } from './playerView.ts';
import type { BoardStore, CampaignRoles, WriteFailure } from './ports.ts';
import { observe } from './sight.ts';

export type MoveError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'not_your_token'
  | 'stale_version'
  | 'move_refused'
  | 'move_blocked'
  | 'unavailable';

export type MoveReply =
  | { ok: true; version: number; cost: number; tokens: BoardToken[] }
  | { ok: false; error: Exclude<MoveError, 'move_refused'> }
  | { ok: false; error: 'move_refused'; reason: MoveReason; step: number };

export type MoveHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
  /** How a rule profile prices movement, or null for a profile this server does not know. */
  movementFor(profileId: string): MovementPolicy | null;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
};

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, MoveError>;

/**
 * Moves a token for a signed-in person. The server loads the whole map, with its secret doors, and
 * decides alone: nothing about the path, the cost or the place of the token is taken from the client
 * but the cells it wants to walk. A player moves only their own token, and one they are shown, on the
 * active board of the campaign; a copy is never theirs to move, and they are told what they are told
 * for a token that is not theirs.
 *
 * A player's move is first judged with only the tokens they are shown, so that no reason to refuse
 * it can come from one they cannot see. If the path is free that way but not with every token, the
 * answer is `move_blocked`, with no reason and no step, and nothing says what is in the way.
 *
 * After the move the party's sight is worked out again and saved with it, and the answer holds
 * the tokens the person is shown after it.
 */
export function createMoveHandler({ store, roles, movementFor, visionFor }: MoveHandlerDeps) {
  return async (userId: string, body: unknown): Promise<MoveReply> => {
    const request = parseMoveBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const board = await store.load(request.boardId);
    const role = board ? await roles.roleOf(board.campaignId, userId) : null;
    if (!board || !role || (role === 'player' && !board.active)) {
      return { ok: false, error: 'board_not_found' };
    }
    if (board.version !== request.version) return { ok: false, error: 'stale_version' };

    const token = board.tokens.find((candidate) => candidate.id === request.tokenId);
    if (!token || (role === 'player' && !isShownToPlayers(token))) {
      return { ok: false, error: 'token_not_found' };
    }
    if (role === 'player' && (token.ownerId !== userId || token.copyOf !== null)) {
      return { ok: false, error: 'not_your_token' };
    }
    const policy = movementFor(board.profileId);
    const vision = visionFor(board.profileId);
    if (!policy || !vision) return { ok: false, error: 'unavailable' };

    const check = (tokens: readonly BoardToken[]) =>
      validateMove(
        { ...board.map, tokens: tokens.map(toMapToken) },
        toMapToken(token),
        request.path,
        policy,
        {
          remainingFeet: token.speedFeet,
          allegiance: allegianceOf(token.side),
          occupants: new Map<string, Allegiance>(
            tokens.map((other) => [other.id, allegianceOf(other.side)]),
          ),
        },
      );
    const checked = check(tokensFor(role, board.tokens));
    if (!checked.ok) {
      const { reason, step } = checked.error;
      return { ok: false, error: 'move_refused', reason, step };
    }
    if (!check(board.tokens).ok) return { ok: false, error: 'move_blocked' };

    const moved = board.tokens.map((other) =>
      other.id === token.id ? { ...other, ...checked.end } : other,
    );
    const { tokens, sight } = observe(board.map, moved, vision);
    const saved = await store.moveToken(board.id, token.id, checked.end, board.version, sight);
    if (!saved.ok) return { ok: false, error: WRITE_ERRORS[saved.error] };
    return {
      ok: true,
      version: saved.version,
      cost: checked.cost,
      tokens: tokensFor(role, tokens),
    };
  };
}

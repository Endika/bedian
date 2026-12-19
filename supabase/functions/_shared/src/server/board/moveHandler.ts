// Generated from src/server/board/moveHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { allegianceOf, isShownToPlayers, toMapToken } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { refusalToPlace } from '../../domain/board/footprint.ts';
import type { MoveReason } from '../../domain/board/MoveError.ts';
import { openGroundOf } from '../../domain/board/openGround.ts';
import { validateMove } from '../../domain/board/validateMove.ts';
import type { Allegiance, MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { parseMoveBody } from './boardBody.ts';
import { type BoardRole, tokensFor } from './playerView.ts';
import type {
  BoardStore,
  CampaignRoles,
  CombatTurns,
  LoadedBoard,
  MoveSpend,
  MoveWriteResult,
} from './ports.ts';
import { observe } from './sight.ts';

export type MoveError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'not_your_token'
  | 'forbidden'
  | 'stale_version'
  | 'move_refused'
  | 'move_blocked'
  | 'not_your_turn'
  | 'turn_moved'
  | 'must_stand'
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
  /** Where a token stands in the combat of its board; without it a move never meets one. */
  turns?: CombatTurns;
};

const FREE_REFUSALS = {
  out_of_bounds: 'out_of_bounds',
  occupied: 'occupied',
} as const satisfies Record<string, MoveReason>;

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  unavailable: 'unavailable',
  turn_moved: 'turn_moved',
} as const satisfies Record<Extract<MoveWriteResult, { ok: false }>['error'], MoveError>;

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
 * The game master may ask for a free move (`free`): the token is put on the last cell of the path, with
 * no walk, no cost and no walls in the way, to mend a token that stands where it cannot move from. The cell
 * must still lie on the map, be free of other tokens and be ground a creature can stand on (`openGroundOf`);
 * a player who asks is told `forbidden`, and nothing is changed.
 *
 * In a combat, a token of its order walks only in its own turn and no further than it has left of it: what
 * its speed gives, plus a dash for each Dash action, less what it has walked, and the feet of the move are
 * taken from the turn with the move. A token on the ground does not walk until it has stood up. A player
 * is refused out of turn (`not_your_turn`), or when their token is not in the order, and told nothing of whose
 * turn it is. The game master moves any token out of its turn at the cost of nothing, within its speed: a forced
 * move. If the turn moves between the look and the write, nothing is written (`turn_moved`).
 *
 * After the move the party's sight is worked out again and saved with it, and the answer holds
 * the tokens the person is shown after it.
 */
export function createMoveHandler({
  store,
  roles,
  movementFor,
  visionFor,
  turns,
}: MoveHandlerDeps) {
  /** Writes the token on `end` with the sight that follows from it, and answers with what `role` is shown. */
  async function save(
    board: LoadedBoard,
    token: BoardToken,
    end: Cell,
    cost: number,
    role: BoardRole,
    userId: string,
    spend?: MoveSpend,
  ): Promise<MoveReply> {
    const vision = visionFor(board.profileId) as VisionPolicy;
    const moved = board.tokens.map((other) =>
      other.id === token.id ? { ...other, ...end } : other,
    );
    const { tokens, sight } = observe(board.map, moved, vision);
    const saved = await store.moveToken(board.id, token.id, end, board.version, sight, spend);
    if (!saved.ok) return { ok: false, error: WRITE_ERRORS[saved.error] };
    return { ok: true, version: saved.version, cost, tokens: tokensFor(role, tokens, userId) };
  }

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

    if (request.free) {
      if (role !== 'gm') return { ok: false, error: 'forbidden' };
      const end = request.path.at(-1) as Cell;
      const standing = board.tokens.filter((other) => other.id !== token.id);
      const refusal = refusalToPlace(board.map, standing, token.size, end);
      if (refusal) {
        return { ok: false, error: 'move_refused', reason: FREE_REFUSALS[refusal], step: 0 };
      }
      if (!openGroundOf(board.map)(token.size, end.x, end.y)) {
        return { ok: false, error: 'move_refused', reason: 'impassable_terrain', step: 0 };
      }
      return save(board, token, end, 0, role, userId);
    }

    const standing = turns ? await turns.standing(board, token) : ({ kind: 'none' } as const);
    if (standing.kind === 'unavailable') return { ok: false, error: 'unavailable' };
    if (role === 'player' && (standing.kind === 'outside' || standing.kind === 'waiting')) {
      return { ok: false, error: 'not_your_turn' };
    }
    if (standing.kind === 'turn' && standing.prone) return { ok: false, error: 'must_stand' };

    const check = (tokens: readonly BoardToken[]) =>
      validateMove(
        { ...board.map, tokens: tokens.map(toMapToken) },
        toMapToken(token),
        request.path,
        policy,
        {
          remainingFeet: standing.kind === 'turn' ? standing.remainingFeet : token.speedFeet,
          allegiance: allegianceOf(token.side),
          occupants: new Map<string, Allegiance>(
            tokens.map((other) => [other.id, allegianceOf(other.side)]),
          ),
        },
      );
    const checked = check(tokensFor(role, board.tokens, userId));
    if (!checked.ok) {
      const { reason, step } = checked.error;
      return { ok: false, error: 'move_refused', reason, step };
    }
    if (!check(board.tokens).ok) return { ok: false, error: 'move_blocked' };

    const spend =
      standing.kind === 'turn'
        ? {
            combatId: standing.combatId,
            round: standing.round,
            position: standing.position,
            feet: checked.cost,
          }
        : undefined;
    return save(board, token, checked.end, checked.cost, role, userId, spend);
  };
}

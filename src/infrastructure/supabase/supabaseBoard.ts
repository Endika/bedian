import type { BoardFailure, BoardGateway } from '../../application/board/BoardGateway';
import {
  doorAnswerFromJson,
  moveAnswerFromJson,
  viewAnswerFromJson,
} from '../../application/board/boardAnswers';
import type { MoveReason } from '../../domain/board/MoveError';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseBoardApi = {
  functions: {
    invoke(
      name: 'board/move' | 'board/door' | 'board/view-as',
      options: { body: object },
    ): Reply<unknown>;
  };
};

const CODES = [
  'invalid_request',
  'board_not_found',
  'token_not_found',
  'not_your_token',
  'player_not_found',
  'stale_version',
  'move_blocked',
  'too_far_from_door',
  'not_a_door',
  'door_locked',
] as const;

const REASONS: readonly MoveReason[] = [
  'out_of_bounds',
  'not_adjacent',
  'blocked_by_wall',
  'corner_cut',
  'impassable_terrain',
  'blocked_by_creature',
  'occupied',
  'too_far',
];

type FunctionError = { name?: unknown; context?: unknown };

/** Reads the short code the function answers with, and for a refused move the rule and the step. */
async function mapBoardError(error: unknown): Promise<BoardFailure> {
  const { name, context } = (typeof error === 'object' && error ? error : {}) as FunctionError;
  if (error instanceof TypeError || name === 'FunctionsFetchError') {
    return { ok: false, error: 'network' };
  }
  if (name !== 'FunctionsHttpError') return { ok: false, error: 'unknown' };
  let body: { error?: unknown } | null | undefined;
  try {
    body = (await (context as { json: () => Promise<unknown> }).json()) as typeof body;
  } catch {
    // No context, no reader or a body that is not JSON: there is no code.
  }
  const code = body?.error;
  if (code === 'move_refused') {
    const { reason: given, step } = body as { reason?: unknown; step: number };
    const reason = REASONS.find((known) => known === given);
    return reason && Number.isInteger(step) && step >= 0
      ? { ok: false, error: 'move_refused', reason, step }
      : { ok: false, error: 'unknown' };
  }
  return { ok: false, error: CODES.find((known) => known === code) ?? 'unknown' };
}

const UNKNOWN: BoardFailure = { ok: false, error: 'unknown' };

export function createSupabaseBoard(api: SupabaseBoardApi): BoardGateway {
  async function call<T>(
    name: 'board/move' | 'board/door' | 'board/view-as',
    body: object,
    read: (raw: unknown) => T | null,
  ) {
    try {
      const { data, error } = await api.functions.invoke(name, { body });
      if (error) return await mapBoardError(error);
      const value = read(data);
      return value ? { ok: true as const, value } : UNKNOWN;
    } catch (error) {
      return await mapBoardError(error);
    }
  }

  return {
    move: ({ boardId, tokenId, path, version }) =>
      call(
        'board/move',
        { boardId, tokenId, path: path.map(({ x, y }) => ({ x, y })), version },
        moveAnswerFromJson,
      ),
    door: ({ boardId, edge, action }) =>
      call(
        'board/door',
        { boardId, edge: { axis: edge.axis, index: edge.index }, action },
        doorAnswerFromJson,
      ),
    viewAs: ({ boardId, viewer }) =>
      call('board/view-as', { boardId, as: viewer }, viewAnswerFromJson),
  };
}

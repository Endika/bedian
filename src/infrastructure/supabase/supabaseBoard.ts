import {
  type BoardError,
  type BoardFailure,
  type BoardGateway,
  isCastSpec,
  type TokenSpec,
} from '../../application/board/BoardGateway';
import {
  activatedBoardFromJson,
  boardSummariesFromRows,
  createdBoardFromJson,
  doorAnswerFromJson,
  edgesAnswerFromJson,
  fogAnswerFromJson,
  gatheredPartyFromJson,
  moveAnswerFromJson,
  placeAnswerFromJson,
  routeAnswerFromJson,
  searchAnswerFromJson,
  secretActAnswerFromJson,
  secretsAnswerFromJson,
  tokensAnswerFromJson,
  tokensMadeFromJson,
  transferredGroupFromJson,
  viewAnswerFromJson,
  wentToMapFromJson,
} from '../../application/board/boardAnswers';
import type { BoardRoute } from '../../application/shared/functionRoutes';
import type { MoveReason } from '../../domain/board/MoveError';
import { attempt, failure, mapBoardDeleteError, mapNetworkError } from './errors';
import { codesOf } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

const LIST_COLUMNS =
  'id, name, version, created_at, source_map_id, background_asset_id, campaigns!boards_campaign_id_fkey(active_board_id)';

export type SupabaseBoardApi = {
  functions: {
    invoke(name: `board/${BoardRoute}`, options: { body: object }): Reply<unknown>;
  };
  rpc(fn: 'board_delete', args: { p_board_id: string }): Reply<unknown>;
  /** Row level security shows the boards of the campaigns the person belongs to. */
  from(table: 'boards'): {
    select(columns: typeof LIST_COLUMNS): {
      eq(
        column: 'campaign_id',
        value: string,
      ): { order(column: 'created_at', options: { ascending: true }): Reply<unknown> };
    };
  };
};

const CODES = codesOf<BoardError>({
  invalid_request: true,
  board_not_found: true,
  campaign_not_found: true,
  map_not_found: true,
  too_many_boards: true,
  map_too_crowded: true,
  board_full: true,
  no_party: true,
  nobody_to_gather: true,
  no_room: true,
  token_not_found: true,
  not_your_token: true,
  player_not_found: true,
  owner_not_player: true,
  no_room_for_copies: true,
  token_linked: true,
  character_not_cast: true,
  character_on_board: true,
  stale_version: true,
  move_blocked: true,
  not_your_turn: true,
  turn_moved: true,
  cannot_act: true,
  nothing_left: true,
  conflict: true,
  rate_limited: true,
  must_stand: true,
  out_of_bounds: true,
  cell_occupied: true,
  cell_blocked: true,
  too_far_from_door: true,
  not_a_door: true,
  door_locked: true,
  forbidden: true,
  not_a_secret_door: true,
  in_combat: true,
  zone_not_found: true,
  not_found: true,
});

const REASONS = codesOf<MoveReason>({
  out_of_bounds: true,
  not_adjacent: true,
  blocked_by_wall: true,
  corner_cut: true,
  impassable_terrain: true,
  blocked_by_creature: true,
  occupied: true,
  too_far: true,
});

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

const tokenBody = (token: TokenSpec): object =>
  isCastSpec(token)
    ? { characterId: token.characterId, x: token.x, y: token.y }
    : {
        label: token.label,
        side: token.side,
        category: token.category,
        ambientScript: token.ambientScript ?? null,
        monsterId: token.monsterId ?? null,
        portrait: token.portrait ?? null,
        noticeDc: token.noticeDc ?? null,
        x: token.x,
        y: token.y,
        speedFeet: token.speedFeet,
        hidden: token.hidden,
        ownerId: token.ownerId ?? null,
      };

const UNKNOWN: BoardFailure = { ok: false, error: 'unknown' };

export function createSupabaseBoard(api: SupabaseBoardApi): BoardGateway {
  async function call<T>(
    name: `board/${BoardRoute}`,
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
    move: ({ boardId, tokenId, path, version, free }) =>
      call(
        'board/move',
        {
          boardId,
          tokenId,
          path: path.map(({ x, y }) => ({ x, y })),
          version,
          ...(free ? { free: true } : {}),
        },
        moveAnswerFromJson,
      ),
    door: ({ boardId, edge, action }) =>
      call(
        'board/door',
        { boardId, edge: { axis: edge.axis, index: edge.index }, action },
        doorAnswerFromJson,
      ),
    edges: ({ boardId, version, changes }) =>
      call(
        'board/edges',
        {
          boardId,
          version,
          edges: changes.map(({ edge, to }) => ({
            edge: { axis: edge.axis, index: edge.index },
            kind: to.kind,
            ...('state' in to ? { state: to.state } : {}),
          })),
        },
        edgesAnswerFromJson,
      ),
    fog: ({ boardId, version, cells, mode }) =>
      call(
        'board/fog',
        { boardId, version, cells: cells.map(({ x, y }) => [x, y]), mode },
        fogAnswerFromJson,
      ),
    ambient: ({ boardId, version }) =>
      call('board/ambient', { boardId, version }, fogAnswerFromJson),
    route: ({ boardId, tokenId }) => call('board/route', { boardId, tokenId }, routeAnswerFromJson),
    setRoute: ({ boardId, tokenId, route }) =>
      call(
        'board/route',
        { boardId, tokenId, route: route === null ? null : route.map(({ x, y }) => ({ x, y })) },
        routeAnswerFromJson,
      ),
    viewAs: ({ boardId, viewer }) =>
      call('board/view-as', { boardId, as: viewer }, viewAnswerFromJson),
    search: ({ boardId, tokenId, requestKey }) =>
      call('board/search', { boardId, tokenId, requestKey }, searchAnswerFromJson),
    secrets: ({ boardId, viewer }) =>
      call('board/secrets', { boardId, viewer }, secretsAnswerFromJson),
    secretAct: ({ boardId, zoneId, action }) =>
      call('board/secret-act', { boardId, zoneId, action }, secretActAnswerFromJson),
    create: ({ campaignId, mapId, name }) =>
      call('board/create', { campaignId, mapId, name }, createdBoardFromJson),
    place: ({ boardId, version, token }) =>
      call('board/place', { boardId, version, token: tokenBody(token) }, placeAnswerFromJson),
    placeMany: ({ boardId, version, tokens, ignoring = [] }) =>
      call(
        'board/place-many',
        {
          boardId,
          version,
          tokens: tokens.map(tokenBody),
          ignoring,
        },
        tokensMadeFromJson,
      ),
    activate: (boardId) => call('board/activate', { boardId }, activatedBoardFromJson),
    deleteBoard: (boardId) =>
      attempt(async () => {
        const { error } = await api.rpc('board_delete', { p_board_id: boardId });
        return error ? failure(error, mapBoardDeleteError) : { ok: true as const, value: null };
      }, mapBoardDeleteError),
    goToMap: (campaignId, mapId) =>
      call('board/go-to-map', { campaignId, mapId }, wentToMapFromJson),
    transfer: (boardId, version, fromBoardId, companionIds) =>
      call(
        'board/transfer',
        { boardId, version, fromBoardId, companionIds },
        transferredGroupFromJson,
      ),
    gather: (boardId, version) => call('board/gather', { boardId, version }, gatheredPartyFromJson),
    remove: ({ boardId, tokenId, version }) =>
      call('board/remove', { boardId, tokenId, version }, tokensAnswerFromJson),
    patch: ({
      boardId,
      tokenId,
      version,
      hidden,
      side,
      label,
      ownerId,
      hp,
      conditions,
      exhaustion,
    }) =>
      call(
        'board/patch',
        { boardId, tokenId, version, hidden, side, label, ownerId, hp, conditions, exhaustion },
        tokensAnswerFromJson,
      ),
    copy: ({ boardId, tokenId, version, count }) =>
      call('board/copy', { boardId, tokenId, version, count }, tokensMadeFromJson),
    disguise: ({ boardId, tokenId, version, label, side, portrait }) =>
      call(
        'board/disguise',
        { boardId, tokenId, version, label, side, portrait },
        tokensAnswerFromJson,
      ),
    reveal: ({ boardId, tokenId, version }) =>
      call('board/reveal', { boardId, tokenId, version }, tokensAnswerFromJson),
    setBars: ({ boardId, tokenId, version, bars }) =>
      call('board/bars', { boardId, tokenId, version, bars }, tokensAnswerFromJson),
    setBorder: ({ boardId, tokenId, version, color }) =>
      call('board/border', { boardId, tokenId, version, color }, tokensAnswerFromJson),
    setNoticeDc: ({ boardId, tokenId, version, dc }) =>
      call('board/notice-dc', { boardId, tokenId, version, dc }, tokensAnswerFromJson),
    removeCopies: ({ boardId, version, tokenId }) =>
      call('board/remove-copies', { boardId, version, tokenId }, tokensAnswerFromJson),
    listBoards: (campaignId) =>
      attempt(async () => {
        const { data, error } = await api
          .from('boards')
          .select(LIST_COLUMNS)
          .eq('campaign_id', campaignId)
          .order('created_at', { ascending: true });
        if (error) return failure(error, mapNetworkError);
        const value = boardSummariesFromRows(data);
        return value ? { ok: true as const, value } : UNKNOWN;
      }, mapNetworkError),
  };
}

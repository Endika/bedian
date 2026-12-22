import {
  type BoardFailure,
  type BoardGateway,
  isCastSpec,
  type TokenSpec,
} from '../../application/board/BoardGateway';
import {
  activatedBoardFromJson,
  boardSummariesFromRows,
  copyAnswerFromJson,
  createdBoardFromJson,
  doorAnswerFromJson,
  edgesAnswerFromJson,
  fogAnswerFromJson,
  gatheredPartyFromJson,
  moveAnswerFromJson,
  placeAnswerFromJson,
  placeManyAnswerFromJson,
  routeAnswerFromJson,
  searchAnswerFromJson,
  secretActAnswerFromJson,
  secretsAnswerFromJson,
  tokensAnswerFromJson,
  transferredGroupFromJson,
  viewAnswerFromJson,
  wentToMapFromJson,
} from '../../application/board/boardAnswers';
import type { MoveReason } from '../../domain/board/MoveError';
import { attempt, failure, mapBoardDeleteError, mapNetworkError } from './errors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

type BoardFunction =
  | 'board/move'
  | 'board/search'
  | 'board/door'
  | 'board/edges'
  | 'board/fog'
  | 'board/view-as'
  | 'board/secrets'
  | 'board/secret-act'
  | 'board/create'
  | 'board/place'
  | 'board/place-many'
  | 'board/activate'
  | 'board/go-to-map'
  | 'board/transfer'
  | 'board/gather'
  | 'board/remove'
  | 'board/patch'
  | 'board/copy'
  | 'board/remove-copies'
  | 'board/disguise'
  | 'board/reveal'
  | 'board/bars'
  | 'board/border'
  | 'board/notice-dc'
  | 'board/ambient'
  | 'board/route';

const LIST_COLUMNS =
  'id, name, version, created_at, source_map_id, background_asset_id, campaigns!boards_campaign_id_fkey(active_board_id)';

export type SupabaseBoardApi = {
  functions: {
    invoke(name: BoardFunction, options: { body: object }): Reply<unknown>;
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

const CODES = [
  'invalid_request',
  'board_not_found',
  'campaign_not_found',
  'map_not_found',
  'too_many_boards',
  'map_too_crowded',
  'board_full',
  'no_party',
  'nobody_to_gather',
  'no_room',
  'token_not_found',
  'not_your_token',
  'player_not_found',
  'owner_not_player',
  'no_room_for_copies',
  'token_linked',
  'character_not_cast',
  'character_on_board',
  'stale_version',
  'move_blocked',
  'not_your_turn',
  'turn_moved',
  'cannot_act',
  'nothing_left',
  'conflict',
  'rate_limited',
  'must_stand',
  'out_of_bounds',
  'cell_occupied',
  'cell_blocked',
  'too_far_from_door',
  'not_a_door',
  'door_locked',
  'forbidden',
  'not_a_secret_door',
  'in_combat',
  'zone_not_found',
  'not_found',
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

const tokenBody = (token: TokenSpec): object =>
  isCastSpec(token)
    ? { characterId: token.characterId, x: token.x, y: token.y }
    : {
        label: token.label,
        side: token.side,
        category: token.category,
        ambientScript: token.ambientScript ?? null,
        monsterId: token.monsterId ?? null,
        noticeDc: token.noticeDc ?? null,
        x: token.x,
        y: token.y,
        speedFeet: token.speedFeet,
        hidden: token.hidden,
        ownerId: token.ownerId ?? null,
      };

const UNKNOWN: BoardFailure = { ok: false, error: 'unknown' };

export function createSupabaseBoard(api: SupabaseBoardApi): BoardGateway {
  async function call<T>(name: BoardFunction, body: object, read: (raw: unknown) => T | null) {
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
        placeManyAnswerFromJson,
      ),
    activate: (boardId) => call('board/activate', { boardId }, activatedBoardFromJson),
    deleteBoard: (boardId) =>
      attempt(async () => {
        const { error } = await api.rpc('board_delete', { p_board_id: boardId });
        return error ? failure(error, mapBoardDeleteError) : { ok: true as const, value: null };
      }, mapBoardDeleteError),
    goToMap: (campaignId, mapId) =>
      call('board/go-to-map', { campaignId, mapId }, wentToMapFromJson),
    transfer: (boardId, version, fromBoardId) =>
      call('board/transfer', { boardId, version, fromBoardId }, transferredGroupFromJson),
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
      call('board/copy', { boardId, tokenId, version, count }, copyAnswerFromJson),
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

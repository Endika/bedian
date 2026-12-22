// Generated from src/infrastructure/supabase/serverBoardStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { decodeFog, encodeFog } from '../../application/board/fogCodec.ts';
import {
  MAP_SCHEMA_VERSION,
  migrateMapData,
  packMap,
  schemaVersionOf,
} from '../../application/board/mapCodec.ts';
import {
  integer,
  list,
  nullable,
  readOrNull,
  shape,
  string,
} from '../../application/character/schema.ts';
import { shownFace } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { emptyFog, type FogMemory } from '../../domain/board/fog/FogMemory.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { TokenBars } from '../../domain/board/tokenBars.ts';
import type { BoardRole } from '../../server/board/playerView.ts';
import type {
  BoardActivator,
  BoardCreator,
  BoardSources,
  BoardStore,
  CampaignProfiles,
  CampaignRoles,
  CastPlacement,
  CreateResult,
  LoadedBoard,
  MoveWriteResult,
  PartyLocator,
  PlaceFailure,
  PlaceResult,
  SeatHolders,
  WalkStore,
  WriteFailure,
  WriteResult,
} from '../../server/board/ports.ts';
import {
  type EventRow,
  type Json,
  toEventRow,
  toSheetChange,
  toSpentChange,
  toTokenChange,
} from './combatRows.ts';
import { type MarkJson, toMarkJson } from './markJson.ts';
import {
  type StoredTokenRow,
  TOKEN_COLUMNS,
  type TokenWrite,
  toToken,
  toTokenRow,
} from './tokenRow.ts';
import { toTrapJson } from './trapRows.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

export type BoardRow = {
  id: string;
  campaign_id: string;
  version: number;
  schema_version: number;
  background_asset_id: string | null;
  board_secrets: { data: unknown } | null;
  campaigns: { profile_id: string; active_board_id: string | null } | null;
};

const BOARD_COLUMNS =
  'id, campaign_id, version, schema_version, background_asset_id, board_secrets(data), campaigns!boards_campaign_id_fkey(profile_id, active_board_id)';

/**
 * The slice of a service-role Supabase client the board function uses. It bypasses row level
 * security, so it must only ever be built inside an Edge Function, never in the browser bundle.
 */
export type ServerBoardApi = {
  from(table: 'boards'): {
    select(columns: typeof PLACED_COLUMNS): {
      eq(
        column: 'campaign_id',
        value: string,
      ): Reply<{ tokens: { character_id: string | null }[] }[]>;
    };
    select(columns: typeof PARTY_COLUMNS): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        neq(
          column: 'id',
          value: string,
        ): {
          eq(
            column: 'tokens.side',
            value: 'party',
          ): {
            or(
              filters: typeof REAL_PARTY,
              options: { referencedTable: 'tokens' },
            ): {
              order(column: 'updated_at', options: { ascending: false }): Reply<{ id: string }[]>;
            };
          };
        };
      };
    };
    select(columns: typeof BOARD_COLUMNS): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<BoardRow> };
    };
    select(columns: 'id'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(
          column: 'source_map_id',
          value: string,
        ): {
          order(
            column: 'created_at',
            options: { ascending: false },
          ): { limit(count: 1): Reply<{ id: string }[]> };
        };
      };
    };
  };
  from(table: 'seat_characters'): {
    select(columns: typeof CAST_COLUMNS): {
      eq(
        column: 'campaign_seats.campaign_id',
        value: string,
      ): {
        order(
          column: 'created_at',
          options: { ascending: true },
        ): Reply<{ character_id: string }[]>;
      };
    };
  };
  from(table: 'tokens'): {
    select(columns: typeof TOKEN_COLUMNS): {
      eq(column: 'board_id', value: string): Reply<StoredTokenRow[]>;
    };
  };
  from(table: 'token_walks'): {
    select(columns: typeof WALK_COLUMNS): {
      eq(column: 'board_id', value: string): Reply<WalkRow[]>;
    };
  };
  from(table: 'board_secret_marks'): {
    select(columns: typeof MARK_COLUMNS): {
      eq(column: 'board_id', value: string): Reply<MarkRow[]>;
    };
  };
  from(table: 'fog'): {
    select(columns: 'explored'): {
      eq(
        column: 'board_id',
        value: string,
      ): {
        eq(column: 'group_key', value: 'party'): { maybeSingle(): Reply<{ explored: string }> };
      };
    };
  };
  from(table: 'campaign_members'): {
    select(columns: 'role'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(column: 'user_id', value: string): { maybeSingle(): Reply<{ role: string }> };
      };
    };
  };
  from(table: 'campaign_seats'): {
    select(columns: 'id'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(column: 'user_id', value: string): { limit(count: 1): Reply<{ id: string }[]> };
      };
    };
  };
  from(table: 'campaigns'): {
    select(columns: 'profile_id'): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<{ profile_id: string }> };
    };
  };
  rpc(
    fn: 'board_apply_move',
    args: {
      p_board_id: string;
      p_token_id: string;
      p_x: number;
      p_y: number;
      p_version: number;
      p_explored: string;
      p_seen: readonly string[];
      p_combat?: string;
      p_round?: number;
      p_position?: number;
      p_feet?: number;
    },
  ): Reply<number>;
  rpc(
    fn: 'board_move_noticing',
    args: {
      p_board_id: string;
      p_token_id: string;
      p_x: number;
      p_y: number;
      p_version: number;
      p_explored: string;
      p_seen: readonly string[];
      p_marks: readonly MarkJson[];
      p_combat?: string;
      p_round?: number;
      p_position?: number;
      p_feet?: number;
      p_snapshot?: unknown;
      p_secret?: unknown;
      p_schema_version?: number;
      p_steps?: readonly string[];
      p_trap?: unknown;
    },
  ): Reply<number>;
  rpc(
    fn: 'board_move_attacked',
    args: {
      p_board_id: string;
      p_token_id: string;
      p_x: number;
      p_y: number;
      p_version: number;
      p_explored: string;
      p_seen: readonly string[];
      p_combat: string;
      p_round: number;
      p_position: number;
      p_feet: number;
      p_request_key: string;
      p_tokens: readonly Json[];
      p_sheets: readonly Json[];
      p_spent: readonly Json[];
      p_events: readonly EventRow[];
      p_fell: boolean;
      p_marks?: readonly MarkJson[];
      p_snapshot?: unknown;
      p_secret?: unknown;
      p_schema_version?: number;
      p_steps?: readonly string[];
      p_trap?: unknown;
    },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_walks' | 'board_apply_walks_again',
    args: {
      p_board_id: string;
      p_version: number;
      p_moves: readonly { id: string; x: number; y: number }[];
      p_places: readonly {
        id: string;
        home_x: number;
        home_y: number;
        last_x: number;
        last_y: number;
        leg: number;
      }[];
      p_explored: string;
      p_seen: readonly string[];
    },
  ): Reply<number>;
  rpc(
    fn: 'board_set_route',
    args: { p_board_id: string; p_token_id: string; p_route: readonly Cell[] | null },
  ): Reply<unknown>;
  rpc(
    fn: 'board_apply_fog',
    args: { p_board_id: string; p_version: number; p_explored: string },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_door',
    args: {
      p_board_id: string;
      p_version: number;
      p_schema_version: number;
      p_snapshot: unknown;
      p_secret: unknown;
      p_explored: string;
      p_seen: readonly string[];
    },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_place_many',
    args: {
      p_board_id: string;
      p_version: number;
      p_tokens: readonly TokenWrite[];
      p_explored: string;
      p_seen: readonly string[];
    },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_cover',
    args: {
      p_board_id: string;
      p_version: number;
      p_token_id: string;
      p_label: string;
      p_side: string;
      p_real_label: string | null;
      p_real_side: string | null;
      p_explored: string;
      p_seen: readonly string[];
      p_portrait: string | null;
    },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_remove_many',
    args: {
      p_board_id: string;
      p_version: number;
      p_token_ids: readonly string[];
      p_explored: string;
      p_seen: readonly string[];
    },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_transfer',
    args: {
      p_from: string;
      p_from_version: number;
      p_to: string;
      p_to_version: number;
      p_moves: readonly { id: string; x: number; y: number }[];
      p_from_secret: unknown;
      p_from_schema: number;
      p_to_secret: unknown;
      p_to_schema: number;
      p_from_explored: string;
      p_from_seen: readonly string[];
      p_to_explored: string;
      p_to_seen: readonly string[];
    },
  ): Reply<{ from_version: number; to_version: number }>;
  rpc(fn: 'board_activate', args: { p_board_id: string }): Reply<null>;
  rpc(
    fn: 'board_apply_remove',
    args: {
      p_board_id: string;
      p_token_id: string;
      p_version: number;
      p_secret: unknown;
      p_schema_version: number;
      p_explored: string;
      p_seen: readonly string[];
    },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_patch',
    args: {
      p_board_id: string;
      p_token_id: string;
      p_side: string;
      p_hidden: boolean;
      p_label: string;
      p_owner_id: string | null;
      p_version: number;
      p_explored: string;
      p_seen: readonly string[];
      p_hp_current: number | null;
      p_hp_max: number | null;
      p_conditions: readonly string[];
      p_exhaustion: number;
    },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_bars',
    args: { p_board_id: string; p_version: number; p_token_id: string; p_bars: TokenBars },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_border',
    args: { p_board_id: string; p_version: number; p_token_id: string; p_color: string | null },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_notice_dc',
    args: { p_board_id: string; p_version: number; p_token_id: string; p_dc: number | null },
  ): Reply<number>;
  rpc(
    fn: 'board_create',
    args: {
      p_campaign_id: string;
      p_name: string;
      p_schema_version: number;
      p_snapshot: unknown;
      p_secret: unknown;
      p_background_asset_id: string | null;
      p_tokens: readonly TokenWrite[];
      p_explored: string;
      p_source_map_id: string;
    },
  ): Reply<unknown>;
};

const MARK_COLUMNS = 'zone_id, token_id, score, dc, found, cells';

/** A step on a zone that warns has no score and no difficulty: it is a mark, but not of a check. */
type MarkRow = {
  zone_id: string;
  token_id: string;
  score: number | null;
  dc: number | null;
  found: boolean | null;
  cells: number[] | null;
};

const WALK_COLUMNS = 'token_id, home_x, home_y, last_x, last_y, route, leg';

type WalkRow = {
  token_id: string;
  home_x: number;
  home_y: number;
  last_x: number;
  last_y: number;
  route: unknown;
  leg: number;
};

/** The route a patrol follows as the database keeps it, or null for none, or for what is not a route. */
const readRoute = (raw: unknown): Cell[] | null =>
  readOrNull(nullable(list(shape({ x: integer, y: integer }))), raw);

// The key is named because the marks of what was noticed relate boards and tokens too.
const PARTY_COLUMNS = 'id, tokens!tokens_board_id_fkey!inner(id)';
const CAST_COLUMNS = 'character_id, campaign_seats!inner(campaign_id)';
const PLACED_COLUMNS = 'tokens!tokens_board_id_fkey(character_id)';
const REAL_PARTY = 'owner_id.not.is.null,character_id.not.is.null';

const FAILURES = new Map<string | undefined, WriteFailure>([
  ['40001', 'stale'],
  ['P0002', 'not_found'],
]);

const MOVE_FAILURES = new Map<string | undefined, Extract<MoveWriteResult, { ok: false }>['error']>(
  [...FAILURES, ['55000', 'turn_moved']],
);

const PLACE_FAILURES = new Map<string | undefined, PlaceFailure>([...FAILURES, ['54000', 'limit']]);

const written = ({ data, error }: Awaited<Reply<number>>): WriteResult =>
  error || typeof data !== 'number'
    ? { ok: false, error: FAILURES.get(error?.code) ?? 'unavailable' }
    : { ok: true, version: data };

const moved = ({ data, error }: Awaited<Reply<number>>): MoveWriteResult =>
  error || typeof data !== 'number'
    ? { ok: false, error: MOVE_FAILURES.get(error?.code) ?? 'unavailable' }
    : { ok: true, version: data };

const placed = ({ data, error }: Awaited<Reply<number>>): PlaceResult =>
  error || typeof data !== 'number'
    ? { ok: false, error: PLACE_FAILURES.get(error?.code) ?? 'unavailable' }
    : { ok: true, version: data };

function toMap(row: BoardRow): GridMap {
  const body = row.board_secrets && migrateMapData(row.board_secrets.data, row.schema_version);
  if (!body) throw new Error('board map unreadable');
  return {
    ...body,
    tokens: [],
    background: row.background_asset_id ? { assetId: row.background_asset_id } : null,
  };
}

export function createServerBoardStore(api: ServerBoardApi): BoardStore {
  async function readFog(
    boardId: string,
    width: number,
    height: number,
  ): Promise<FogMemory | 'unreadable'> {
    const { data, error } = await api
      .from('fog')
      .select('explored')
      .eq('board_id', boardId)
      .eq('group_key', 'party')
      .maybeSingle();
    if (error) throw new Error('fog lookup failed');
    if (!data) return emptyFog(width, height);
    return decodeFog(data.explored, width, height) ?? 'unreadable';
  }

  return {
    async load(boardId): Promise<LoadedBoard | null> {
      const { data: row, error } = await api
        .from('boards')
        .select(BOARD_COLUMNS)
        .eq('id', boardId)
        .maybeSingle();
      if (error) throw new Error('board lookup failed');
      if (!row) return null;
      const { data: tokens, error: tokensError } = await api
        .from('tokens')
        .select(TOKEN_COLUMNS)
        .eq('board_id', boardId);
      if (tokensError || !tokens || !row.campaigns) throw new Error('board lookup failed');
      return {
        id: row.id,
        campaignId: row.campaign_id,
        profileId: row.campaigns.profile_id,
        version: row.version,
        active: row.campaigns.active_board_id === row.id,
        map: toMap(row),
        tokens: tokens.map(toToken),
      };
    },

    readFog,

    async loadFog(boardId, width, height) {
      const fog = await readFog(boardId, width, height);
      return fog === 'unreadable' ? emptyFog(width, height) : fog;
    },

    async moveToken(boardId, tokenId, to, version, sight, spend, marks, doors, secrets) {
      const args = {
        p_board_id: boardId,
        p_token_id: tokenId,
        p_x: to.x,
        p_y: to.y,
        p_version: version,
        p_explored: encodeFog(sight.explored),
        p_seen: sight.seen,
      };
      const noticed = marks?.map(toMarkJson) ?? (secrets && []);
      const walked = secrets && {
        p_steps: secrets.steps,
        ...(secrets.trap && { p_trap: toTrapJson(secrets.trap) }),
      };
      const door = doors && {
        p_snapshot: packMap(doors.shown),
        p_secret: packMap(doors.whole),
        p_schema_version: schemaVersionOf(doors.whole),
      };
      if (spend?.attack) {
        const { attack } = spend;
        return moved(
          await api.rpc('board_move_attacked', {
            ...args,
            p_combat: spend.combatId,
            p_round: spend.round,
            p_position: spend.position,
            p_feet: spend.feet,
            p_request_key: attack.requestKey,
            p_tokens: attack.tokens.map(toTokenChange),
            p_sheets: attack.sheets.map(toSheetChange),
            p_spent: attack.spent.map(toSpentChange),
            p_events: attack.events.map(toEventRow),
            p_fell: attack.fell,
            ...(noticed && { p_marks: noticed }),
            ...door,
            ...walked,
          }),
        );
      }
      const turn = spend && {
        p_combat: spend.combatId,
        p_round: spend.round,
        p_position: spend.position,
        p_feet: spend.feet,
      };
      return moved(
        noticed === undefined
          ? await api.rpc('board_apply_move', { ...args, ...turn })
          : await api.rpc('board_move_noticing', {
              ...args,
              ...turn,
              p_marks: noticed,
              ...door,
              ...walked,
            }),
      );
    },

    async marksOf(boardId) {
      const { data, error } = await api
        .from('board_secret_marks')
        .select(MARK_COLUMNS)
        .eq('board_id', boardId);
      if (error || data === null) throw new Error('marks lookup failed');
      return data.flatMap((row) =>
        row.score === null || row.dc === null
          ? []
          : [
              {
                zoneId: row.zone_id,
                tokenId: row.token_id,
                score: row.score,
                dc: row.dc,
                found: row.found === true,
                ...(row.cells && { cells: row.cells }),
              },
            ],
      );
    },

    async saveFog(boardId, explored, version) {
      return written(
        await api.rpc('board_apply_fog', {
          p_board_id: boardId,
          p_version: version,
          p_explored: encodeFog(explored),
        }),
      );
    },

    async saveMap(boardId, whole, shown, version, sight) {
      return written(
        await api.rpc('board_apply_door', {
          p_board_id: boardId,
          p_version: version,
          p_schema_version: schemaVersionOf(whole),
          p_snapshot: packMap(shown),
          p_secret: packMap(whole),
          p_explored: encodeFog(sight.explored),
          p_seen: sight.seen,
        }),
      );
    },

    async placeTokens(boardId, tokens, version, sight) {
      return placed(
        await api.rpc('board_apply_place_many', {
          p_board_id: boardId,
          p_version: version,
          p_tokens: tokens.map(toTokenRow),
          p_explored: encodeFog(sight.explored),
          p_seen: sight.seen,
        }),
      );
    },

    async removeToken(boardId, tokenId, whole, version, sight) {
      return written(
        await api.rpc('board_apply_remove', {
          p_board_id: boardId,
          p_token_id: tokenId,
          p_version: version,
          p_secret: whole && packMap(whole),
          p_schema_version: whole ? schemaVersionOf(whole) : MAP_SCHEMA_VERSION,
          p_explored: encodeFog(sight.explored),
          p_seen: sight.seen,
        }),
      );
    },

    async removeTokens(boardId, tokenIds, version, sight) {
      return written(
        await api.rpc('board_apply_remove_many', {
          p_board_id: boardId,
          p_version: version,
          p_token_ids: tokenIds,
          p_explored: encodeFog(sight.explored),
          p_seen: sight.seen,
        }),
      );
    },

    async transferTokens({ from, to, moves }) {
      const { data, error } = await api.rpc('board_apply_transfer', {
        p_from: from.boardId,
        p_from_version: from.version,
        p_to: to.boardId,
        p_to_version: to.version,
        p_moves: moves,
        p_from_secret: from.whole && packMap(from.whole),
        p_from_schema: from.whole ? schemaVersionOf(from.whole) : MAP_SCHEMA_VERSION,
        p_to_secret: to.whole && packMap(to.whole),
        p_to_schema: to.whole ? schemaVersionOf(to.whole) : MAP_SCHEMA_VERSION,
        p_from_explored: encodeFog(from.sight.explored),
        p_from_seen: from.sight.seen,
        p_to_explored: encodeFog(to.sight.explored),
        p_to_seen: to.sight.seen,
      });
      if (error || !data) return { ok: false, error: FAILURES.get(error?.code) ?? 'unavailable' };
      return { ok: true, fromVersion: data.from_version, toVersion: data.to_version };
    },

    async coverToken(boardId, token, version, sight) {
      const shown = shownFace(token);
      return written(
        await api.rpc('board_apply_cover', {
          p_board_id: boardId,
          p_version: version,
          p_token_id: token.id,
          p_label: shown.label,
          p_side: shown.side,
          p_real_label: token.cover ? token.label : null,
          p_real_side: token.cover ? token.side : null,
          p_explored: encodeFog(sight.explored),
          p_seen: sight.seen,
          p_portrait: token.cover?.portrait ?? null,
        }),
      );
    },

    async patchToken(boardId, token, version, sight) {
      const shown = shownFace(token);
      return written(
        await api.rpc('board_apply_patch', {
          p_board_id: boardId,
          p_token_id: token.id,
          p_side: shown.side,
          p_hidden: token.hidden,
          p_label: shown.label,
          p_owner_id: token.ownerId,
          p_version: version,
          p_explored: encodeFog(sight.explored),
          p_seen: sight.seen,
          p_hp_current: token.hpCurrent,
          p_hp_max: token.hpMax,
          p_conditions: token.conditions,
          p_exhaustion: token.exhaustion,
        }),
      );
    },

    async setBars(boardId, tokenId, bars, version) {
      return written(
        await api.rpc('board_apply_bars', {
          p_board_id: boardId,
          p_version: version,
          p_token_id: tokenId,
          p_bars: bars,
        }),
      );
    },

    async setBorder(boardId, tokenId, color, version) {
      return written(
        await api.rpc('board_apply_border', {
          p_board_id: boardId,
          p_version: version,
          p_token_id: tokenId,
          p_color: color,
        }),
      );
    },

    async setNoticeDc(boardId, tokenId, dc, version) {
      return written(
        await api.rpc('board_apply_notice_dc', {
          p_board_id: boardId,
          p_version: version,
          p_token_id: tokenId,
          p_dc: dc,
        }),
      );
    },
  };
}

export function createServerBoardActivator(api: ServerBoardApi): BoardActivator {
  return {
    async activate(boardId) {
      const { error } = await api.rpc('board_activate', { p_board_id: boardId });
      if (!error) return { ok: true };
      return { ok: false, error: error.code === 'P0002' ? 'not_found' : 'unavailable' };
    },
  };
}

export function createServerBoardSources(api: ServerBoardApi): BoardSources {
  return {
    async newestFrom(campaignId, mapId) {
      const { data, error } = await api
        .from('boards')
        .select('id')
        .eq('campaign_id', campaignId)
        .eq('source_map_id', mapId)
        .order('created_at', { ascending: false })
        .limit(1);
      if (error) throw new Error('board lookup failed');
      return data?.[0]?.id ?? null;
    },
  };
}

export function createServerPartyLocator(api: ServerBoardApi): PartyLocator {
  return {
    async holdingParty(campaignId, exceptId) {
      const { data, error } = await api
        .from('boards')
        .select(PARTY_COLUMNS)
        .eq('campaign_id', campaignId)
        .neq('id', exceptId)
        .eq('tokens.side', 'party')
        .or(REAL_PARTY, { referencedTable: 'tokens' })
        .order('updated_at', { ascending: false });
      if (error || !data) throw new Error('party lookup failed');
      return data.map(({ id }) => id);
    },
  };
}

export function createServerCastPlacement(api: ServerBoardApi): CastPlacement {
  return {
    async unplacedIn(campaignId) {
      const { data: cast, error: castError } = await api
        .from('seat_characters')
        .select(CAST_COLUMNS)
        .eq('campaign_seats.campaign_id', campaignId)
        .order('created_at', { ascending: true });
      const { data: boards, error: boardsError } = await api
        .from('boards')
        .select(PLACED_COLUMNS)
        .eq('campaign_id', campaignId);
      if (castError || cast === null || boardsError || boards === null) {
        throw new Error('cast placement lookup failed');
      }
      const placed = new Set(boards.flatMap(({ tokens }) => tokens.map((t) => t.character_id)));
      return cast.map(({ character_id }) => character_id).filter((id) => !placed.has(id));
    },
  };
}

export function createServerRoles(api: ServerBoardApi): CampaignRoles {
  return {
    async roleOf(campaignId, userId): Promise<BoardRole | null> {
      const { data, error } = await api
        .from('campaign_members')
        .select('role')
        .eq('campaign_id', campaignId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error('membership lookup failed');
      return data?.role === 'gm' || data?.role === 'player' ? data.role : null;
    },
  };
}

export function createServerSeatHolders(api: ServerBoardApi): SeatHolders {
  return {
    async holdsSeat(campaignId, userId) {
      const { data, error } = await api
        .from('campaign_seats')
        .select('id')
        .eq('campaign_id', campaignId)
        .eq('user_id', userId)
        .limit(1);
      if (error) throw new Error('seat lookup failed');
      return (data?.length ?? 0) > 0;
    },
  };
}

export function createServerProfiles(api: ServerBoardApi): CampaignProfiles {
  return {
    async profileOf(campaignId) {
      const { data, error } = await api
        .from('campaigns')
        .select('profile_id')
        .eq('id', campaignId)
        .maybeSingle();
      if (error) throw new Error('campaign lookup failed');
      return data?.profile_id ?? null;
    },
  };
}

const CREATE_FAILURES = new Map<string | undefined, 'limit' | 'not_found'>([
  ['54000', 'limit'],
  ['23503', 'not_found'],
]);

const createdBoard = shape({ id: string, version: integer });

export function createServerWalkStore(api: ServerBoardApi): WalkStore {
  return {
    async memories(boardId) {
      const { data, error } = await api
        .from('token_walks')
        .select(WALK_COLUMNS)
        .eq('board_id', boardId);
      if (error || data === null) throw new Error('walks lookup failed');
      return data.map((row) => ({
        tokenId: row.token_id,
        home: { x: row.home_x, y: row.home_y },
        last: { x: row.last_x, y: row.last_y },
        route: readRoute(row.route),
        leg: row.leg,
      }));
    },

    async apply(boardId, version, walk, sight, again) {
      return written(
        await api.rpc(again ? 'board_apply_walks_again' : 'board_apply_walks', {
          p_board_id: boardId,
          p_version: version,
          p_moves: walk.moves.map(({ tokenId, to }) => ({ id: tokenId, x: to.x, y: to.y })),
          p_places: walk.places.map(({ tokenId, home, last, leg }) => ({
            id: tokenId,
            home_x: home.x,
            home_y: home.y,
            last_x: last.x,
            last_y: last.y,
            leg,
          })),
          p_explored: encodeFog(sight.explored),
          p_seen: sight.seen,
        }),
      );
    },

    async setRoute(boardId, tokenId, route) {
      const { error } = await api.rpc('board_set_route', {
        p_board_id: boardId,
        p_token_id: tokenId,
        p_route: route === null ? null : route.map(({ x, y }) => ({ x, y })),
      });
      if (!error) return { ok: true };
      return { ok: false, error: error.code === 'P0002' ? 'not_found' : 'unavailable' };
    },
  };
}

export function createServerBoardCreator(api: ServerBoardApi): BoardCreator {
  return {
    async create({
      campaignId,
      name,
      whole,
      shown,
      tokens,
      explored,
      sourceMapId,
    }): Promise<CreateResult> {
      const { data, error } = await api.rpc('board_create', {
        p_campaign_id: campaignId,
        p_name: name,
        p_schema_version: schemaVersionOf(whole),
        p_snapshot: packMap(shown),
        p_secret: packMap(whole),
        p_background_asset_id: whole.background?.assetId ?? null,
        p_tokens: tokens.map(toTokenRow),
        p_explored: encodeFog(explored),
        p_source_map_id: sourceMapId,
      });
      const created = error ? null : readOrNull(createdBoard, data);
      return created
        ? { ok: true, boardId: created.id, version: created.version }
        : { ok: false, error: CREATE_FAILURES.get(error?.code) ?? 'unavailable' };
    },
  };
}

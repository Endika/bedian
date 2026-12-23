// Generated from src/infrastructure/supabase/serverBoardStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { decodeFog, encodeFog } from '../../application/board/fogCodec.ts';
import { migrateMapData } from '../../application/board/mapCodec.ts';
import { shownFace } from '../../domain/board/BoardToken.ts';
import { emptyFog, type FogMemory } from '../../domain/board/fog/FogMemory.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { TokenBars } from '../../domain/board/tokenBars.ts';
import type {
  BoardStore,
  LoadedBoard,
  MoveWriteResult,
  PlaceResult,
} from '../../server/board/ports.ts';
import {
  type MapArgs,
  mapArgs,
  type Reply,
  type SightArgs,
  secretOf,
  sightArgs,
  type VersionArgs,
  versionArgs,
  versionOr,
  WRITE_FAILURES,
  written,
} from './boardReply.ts';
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
 * The slice of a service-role Supabase client it uses. It bypasses row level security, so it must
 * only ever be built inside an Edge Function, never in the browser bundle.
 */
export type ServerBoardApi = {
  from(table: 'boards'): {
    select(columns: typeof BOARD_COLUMNS): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<BoardRow> };
    };
  };
  from(table: 'tokens'): {
    select(columns: typeof TOKEN_COLUMNS): {
      eq(column: 'board_id', value: string): Reply<StoredTokenRow[]>;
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
  rpc(
    fn: 'board_apply_move',
    args: VersionArgs &
      SightArgs & {
        p_token_id: string;
        p_x: number;
        p_y: number;
        p_combat?: string;
        p_round?: number;
        p_position?: number;
        p_feet?: number;
      },
  ): Reply<number>;
  rpc(
    fn: 'board_move_noticing',
    args: VersionArgs &
      SightArgs &
      Partial<MapArgs> & {
        p_token_id: string;
        p_x: number;
        p_y: number;
        p_marks: readonly MarkJson[];
        p_combat?: string;
        p_round?: number;
        p_position?: number;
        p_feet?: number;
        p_steps?: readonly string[];
        p_trap?: unknown;
      },
  ): Reply<number>;
  rpc(
    fn: 'board_move_attacked',
    args: VersionArgs &
      SightArgs &
      Partial<MapArgs> & {
        p_token_id: string;
        p_x: number;
        p_y: number;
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
        p_steps?: readonly string[];
        p_trap?: unknown;
      },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_fog',
    args: VersionArgs & {
      p_explored: string;
    },
  ): Reply<number>;
  rpc(fn: 'board_apply_door', args: VersionArgs & SightArgs & MapArgs): Reply<number>;
  rpc(
    fn: 'board_apply_place_many',
    args: VersionArgs &
      SightArgs & {
        p_tokens: readonly TokenWrite[];
      },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_cover',
    args: VersionArgs &
      SightArgs & {
        p_token_id: string;
        p_label: string;
        p_side: string;
        p_real_label: string | null;
        p_real_side: string | null;
        p_portrait: string | null;
      },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_remove_many',
    args: VersionArgs &
      SightArgs & {
        p_token_ids: readonly string[];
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
  rpc(
    fn: 'board_apply_remove',
    args: VersionArgs &
      SightArgs & {
        p_token_id: string;
        p_secret: unknown;
        p_schema_version: number;
      },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_patch',
    args: VersionArgs &
      SightArgs & {
        p_token_id: string;
        p_side: string;
        p_hidden: boolean;
        p_label: string;
        p_owner_id: string | null;
        p_hp_current: number | null;
        p_hp_max: number | null;
        p_conditions: readonly string[];
        p_exhaustion: number;
      },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_bars',
    args: VersionArgs & {
      p_token_id: string;
      p_bars: TokenBars;
    },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_border',
    args: VersionArgs & {
      p_token_id: string;
      p_color: string | null;
    },
  ): Reply<number>;
  rpc(
    fn: 'board_apply_notice_dc',
    args: VersionArgs & {
      p_token_id: string;
      p_dc: number | null;
    },
  ): Reply<number>;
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

const moved: (reply: Awaited<Reply<number>>) => MoveWriteResult = versionOr(
  new Map([...WRITE_FAILURES, ['55000', 'turn_moved']]),
);

const placed: (reply: Awaited<Reply<number>>) => PlaceResult = versionOr(
  new Map([...WRITE_FAILURES, ['54000', 'limit']]),
);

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
        ...versionArgs(boardId, version),
        p_token_id: tokenId,
        p_x: to.x,
        p_y: to.y,

        ...sightArgs(sight),
      };
      const noticed = marks?.map(toMarkJson) ?? (secrets && []);
      const walked = secrets && {
        p_steps: secrets.steps,
        ...(secrets.trap && { p_trap: toTrapJson(secrets.trap) }),
      };
      const door = doors && mapArgs(doors.whole, doors.shown);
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
          ...versionArgs(boardId, version),
          p_explored: encodeFog(explored),
        }),
      );
    },

    async saveMap(boardId, whole, shown, version, sight) {
      return written(
        await api.rpc('board_apply_door', {
          ...versionArgs(boardId, version),
          ...mapArgs(whole, shown),
          ...sightArgs(sight),
        }),
      );
    },

    async placeTokens(boardId, tokens, version, sight) {
      return placed(
        await api.rpc('board_apply_place_many', {
          ...versionArgs(boardId, version),
          p_tokens: tokens.map(toTokenRow),
          ...sightArgs(sight),
        }),
      );
    },

    async removeToken(boardId, tokenId, whole, version, sight) {
      const map = secretOf(whole);
      return written(
        await api.rpc('board_apply_remove', {
          ...versionArgs(boardId, version),
          p_token_id: tokenId,

          p_secret: map.secret,
          p_schema_version: map.schema,
          ...sightArgs(sight),
        }),
      );
    },

    async removeTokens(boardId, tokenIds, version, sight) {
      return written(
        await api.rpc('board_apply_remove_many', {
          ...versionArgs(boardId, version),
          p_token_ids: tokenIds,
          ...sightArgs(sight),
        }),
      );
    },

    async transferTokens({ from, to, moves }) {
      const fromMap = secretOf(from.whole);
      const toMap = secretOf(to.whole);
      const { data, error } = await api.rpc('board_apply_transfer', {
        p_from: from.boardId,
        p_from_version: from.version,
        p_to: to.boardId,
        p_to_version: to.version,
        p_moves: moves,
        p_from_secret: fromMap.secret,
        p_from_schema: fromMap.schema,
        p_to_secret: toMap.secret,
        p_to_schema: toMap.schema,
        p_from_explored: encodeFog(from.sight.explored),
        p_from_seen: from.sight.seen,
        p_to_explored: encodeFog(to.sight.explored),
        p_to_seen: to.sight.seen,
      });
      if (error || !data)
        return { ok: false, error: WRITE_FAILURES.get(error?.code) ?? 'unavailable' };
      return { ok: true, fromVersion: data.from_version, toVersion: data.to_version };
    },

    async coverToken(boardId, token, version, sight) {
      const shown = shownFace(token);
      return written(
        await api.rpc('board_apply_cover', {
          ...versionArgs(boardId, version),
          p_token_id: token.id,
          p_label: shown.label,
          p_side: shown.side,
          p_real_label: token.cover ? token.label : null,
          p_real_side: token.cover ? token.side : null,
          ...sightArgs(sight),
          p_portrait: token.cover?.portrait ?? null,
        }),
      );
    },

    async patchToken(boardId, token, version, sight) {
      const shown = shownFace(token);
      return written(
        await api.rpc('board_apply_patch', {
          ...versionArgs(boardId, version),
          p_token_id: token.id,
          p_side: shown.side,
          p_hidden: token.hidden,
          p_label: shown.label,
          p_owner_id: token.ownerId,

          ...sightArgs(sight),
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
          ...versionArgs(boardId, version),
          p_token_id: tokenId,
          p_bars: bars,
        }),
      );
    },

    async setBorder(boardId, tokenId, color, version) {
      return written(
        await api.rpc('board_apply_border', {
          ...versionArgs(boardId, version),
          p_token_id: tokenId,
          p_color: color,
        }),
      );
    },

    async setNoticeDc(boardId, tokenId, dc, version) {
      return written(
        await api.rpc('board_apply_notice_dc', {
          ...versionArgs(boardId, version),
          p_token_id: tokenId,
          p_dc: dc,
        }),
      );
    },
  };
}

// Generated from src/infrastructure/supabase/sceneTables.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { decodeFog } from '../../application/board/fogCodec.ts';
import { fromRecord } from '../../application/character/characterDto.ts';
import {
  ROLL_COLUMNS,
  type RollMessage,
  rollMessageFromRow,
} from '../../application/dice/RollMessage.ts';
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { isExplored } from '../../domain/board/fog/FogMemory.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { Dossier } from '../../domain/campaign/dossier/Dossier.ts';
import { parseDossier } from '../../domain/campaign/dossier/parseDossier.ts';
import type { Character } from '../../domain/character/Character.ts';
import { AI_CAST_COLUMNS } from './aiCast.ts';
import type { ConcentrationReadApi } from './serverConcentrations.ts';
import type { ServerHomebrewApi } from './serverHomebrewTables.ts';
import type { LastingReadApi } from './serverLastingEffects.ts';
import type { SessionMemoryApi } from './serverSessionMemory.ts';
import type { ServerTownsfolkApi } from './serverTownsfolk.ts';
import type { TableSettingsColumns } from './tableSettingsRow.ts';
import { type StoredTokenRow, TOKEN_COLUMNS, toToken } from './tokenRow.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

export type SceneBoardRow = {
  id: string;
  name: string;
  map_snapshot: unknown;
  schema_version: number;
  source_map_id: string | null;
  campaigns:
    | (TableSettingsColumns & {
        profile_id: string;
        /** Only tells whether the table has sessions; summaries are read apart. */
        game_sessions: { number: number }[];
      })
    | null;
};

type SceneCharacterRow = {
  id: string;
  profile_id: string;
  schema_version: number;
  data: unknown;
  updated_at: string;
};

const BOARD_COLUMNS =
  'id, name, map_snapshot, schema_version, source_map_id, campaigns!boards_campaign_id_fkey(profile_id, play_mode, gm_mode, lines, veils, romance, distance_unit, reply_length, bar_colors, game_sessions(number))';
const CHARACTER_COLUMNS = 'id, profile_id, schema_version, data, updated_at';

/** Reads the players' map snapshot, never `board_secrets`. */
export type ServerSceneApi = SessionMemoryApi &
  ConcentrationReadApi &
  LastingReadApi &
  ServerTownsfolkApi &
  ServerHomebrewApi & {
    from(table: 'boards'): {
      select(columns: typeof BOARD_COLUMNS): {
        eq(
          column: 'id',
          value: string,
        ): {
          eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<SceneBoardRow> };
        };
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
    from(table: 'campaign_dossiers'): {
      select(columns: 'data'): {
        eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<{ data: unknown }> };
      };
    };
    from(table: 'tokens'): {
      select(columns: typeof TOKEN_COLUMNS): {
        eq(column: 'board_id', value: string): Reply<StoredTokenRow[]>;
      };
    };
    from(table: 'rolls'): {
      select(columns: typeof ROLL_COLUMNS): {
        eq(
          column: 'campaign_id',
          value: string,
        ): {
          eq(
            column: 'visibility',
            value: 'public',
          ): {
            order(
              column: 'created_at',
              options: { ascending: false },
            ): { limit(count: number): Reply<unknown[]> };
          };
        };
      };
    };
    from(table: 'campaign_members'): {
      select(columns: 'user_id'): {
        eq(column: 'campaign_id', value: string): Reply<{ user_id: string }[]>;
      };
    };
    from(table: 'seat_characters'): {
      select(columns: typeof AI_CAST_COLUMNS): {
        eq(
          column: 'campaign_seats.campaign_id',
          value: string,
        ): {
          eq(column: 'campaign_seats.controller', value: 'ai'): Reply<{ character_id: string }[]>;
        };
      };
    };
    from(table: 'characters'): {
      select(columns: typeof CHARACTER_COLUMNS): {
        in(
          column: 'id',
          values: readonly string[],
        ): {
          in(
            column: 'owner_id',
            values: readonly string[],
          ): { eq(column: 'profile_id', value: string): Reply<SceneCharacterRow[]> };
        };
      };
    };
  };

/** Older rolls do not change what happens next. */
export const RECENT_ROLLS = 10;

export const failed = (): never => {
  throw new Error('scene lookup failed');
};

async function rowsOf<T>(reply: Reply<T[]>): Promise<T[]> {
  const { data, error } = await reply;
  return error || data === null ? failed() : data;
}

/** A dossier that cannot be read does not stop the turn: the game master is told it is ignored. */
export async function dossierOf(
  api: ServerSceneApi,
  campaignId: string,
): Promise<Dossier | 'unreadable' | null> {
  const { data, error } = await api
    .from('campaign_dossiers')
    .select('data')
    .eq('campaign_id', campaignId)
    .maybeSingle();
  if (error) return failed();
  if (!data) return null;
  const parsed = parseDossier(data.data);
  return parsed.ok ? parsed.dossier : 'unreadable';
}

/** Cell indexes: all without fog, else the explored ones. An unreadable or missing memory knows no cell, so nothing unseen reaches the model. */
export async function partyKnows(
  api: ServerSceneApi,
  boardId: string,
  map: Pick<GridMap, 'width' | 'height' | 'fog'>,
): Promise<(index: number) => boolean> {
  if (!map.fog) return () => true;
  const { data, error } = await api
    .from('fog')
    .select('explored')
    .eq('board_id', boardId)
    .eq('group_key', 'party')
    .maybeSingle();
  if (error) return failed();
  const memory = data ? decodeFog(data.explored, map.width, map.height) : null;
  return (index) => memory !== null && isExplored(memory, index);
}

export async function boardRowOf(
  api: ServerSceneApi,
  campaignId: string,
  boardId: string,
): Promise<SceneBoardRow | null> {
  const { data, error } = await api
    .from('boards')
    .select(BOARD_COLUMNS)
    .eq('id', boardId)
    .eq('campaign_id', campaignId)
    .maybeSingle();
  return error ? failed() : data;
}

/** Oldest first. */
export async function publicRollsOf(
  api: ServerSceneApi,
  campaignId: string,
): Promise<RollMessage[]> {
  const rows = await rowsOf(
    api
      .from('rolls')
      .select(ROLL_COLUMNS)
      .eq('campaign_id', campaignId)
      .eq('visibility', 'public')
      .order('created_at', { ascending: false })
      .limit(RECENT_ROLLS),
  );
  return rows.map((row) => rollMessageFromRow(row) ?? failed()).reverse();
}

export const tokensOf = async (api: ServerSceneApi, boardId: string): Promise<BoardToken[]> =>
  (await rowsOf(api.from('tokens').select(TOKEN_COLUMNS).eq('board_id', boardId))).map(toToken);

export async function aiCastOf(api: ServerSceneApi, campaignId: string): Promise<Set<string>> {
  const rows = await rowsOf(
    api
      .from('seat_characters')
      .select(AI_CAST_COLUMNS)
      .eq('campaign_seats.campaign_id', campaignId)
      .eq('campaign_seats.controller', 'ai'),
  );
  return new Set(rows.map((row) => row.character_id));
}

/** Only the campaign's own members and profile. An unreadable sheet is left out, so one old sheet does not stop the table. */
export async function sheetsOf(
  api: ServerSceneApi,
  campaignId: string,
  profileId: string,
  ids: readonly string[],
): Promise<Character[]> {
  const members = await rowsOf(
    api.from('campaign_members').select('user_id').eq('campaign_id', campaignId),
  );
  const rows = await rowsOf(
    api
      .from('characters')
      .select(CHARACTER_COLUMNS)
      .in('id', ids)
      .in(
        'owner_id',
        members.map((member) => member.user_id),
      )
      .eq('profile_id', profileId),
  );
  return rows
    .map((row) =>
      fromRecord({
        id: row.id,
        profileId: row.profile_id,
        schemaVersion: row.schema_version,
        data: row.data,
        updatedAt: row.updated_at,
      }),
    )
    .filter((stored) => stored !== null)
    .map(({ character }) => character);
}

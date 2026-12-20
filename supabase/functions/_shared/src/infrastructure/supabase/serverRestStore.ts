// Generated from src/infrastructure/supabase/serverRestStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  RestApplyResult,
  RestBoard,
  RestEvent,
  RestSheet,
  RestStore,
  RestWrite,
  SpentHitDice,
} from '../../server/rest/ports.ts';
import { SHEET_COLUMNS, type SheetRow, sheetCharacter } from './characterSheet.ts';
import { toTokenChange } from './combatRows.ts';
import type { MaxHitPointsOf } from './serverPartyVitals.ts';
import type { RuleProfiles } from './serverSceneSource.ts';
import { type StoredTokenRow, TOKEN_COLUMNS, toToken } from './tokenRow.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/** The rows of a read that must have an answer, or the failure of the lookup named. */
const rowsOf = <T>({ data, error }: Awaited<Reply<T>>, lookup: string): T => {
  if (error || data === null) throw new Error(`${lookup} lookup failed`);
  return data;
};

type Json = Record<string, unknown>;

type TokenOfBoard = StoredTokenRow & { board_id: string };

type EventRow = {
  actor_kind: 'person' | 'ai_gm' | 'companion';
  actor_user_id: string | null;
  actor_seat_id: string | null;
  kind: 'rest';
  visibility: 'all';
  body: RestEvent['body'];
};

/**
 * The slice of a service-role Supabase client the rest function uses to read a table and rest it. It bypasses
 * row level security, so it must only ever be built inside an Edge Function.
 */
export type ServerRestApi = {
  from(table: 'campaigns'): {
    select(columns: 'owner_id, profile_id'): {
      eq(
        column: 'id',
        value: string,
      ): { maybeSingle(): Reply<{ owner_id: string; profile_id: string }> };
    };
  };
  from(table: 'campaign_days'): {
    select(columns: 'day'): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<{ day: number }> };
    };
  };
  from(table: 'combats'): {
    select(columns: 'id'): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<{ id: string }> };
    };
  };
  from(table: 'boards'): {
    select(columns: 'id, version'): {
      eq(column: 'campaign_id', value: string): Reply<{ id: string; version: number }[]>;
    };
  };
  from(table: 'tokens'): {
    select(columns: typeof TOKEN_COLUMNS): {
      in(column: 'board_id', values: readonly string[]): Reply<TokenOfBoard[]>;
    };
  };
  from(table: 'characters'): {
    select(columns: typeof SHEET_COLUMNS): {
      in(
        column: 'id',
        values: readonly string[],
      ): { eq(column: 'profile_id', value: string): Reply<SheetRow[]> };
    };
  };
  from(table: 'character_wear'): {
    select(columns: 'character_id, spent_hit_dice'): {
      in(
        column: 'character_id',
        values: readonly string[],
      ): Reply<{ character_id: string; spent_hit_dice: SpentHitDice }[]>;
    };
  };
  from(table: 'game_events'): {
    select(columns: 'seq'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(column: 'request_key', value: string): { limit(count: 1): Reply<{ seq: number }[]> };
      };
    };
  };
  rpc(
    fn: 'rest_apply',
    args: {
      p_campaign: string;
      p_request_key: string;
      p_day: number;
      p_boards: readonly Json[];
      p_sheets: readonly Json[];
      p_wear: readonly Json[];
      p_event: EventRow;
    },
  ): Reply<{ applied: boolean; day?: number; reason?: string }>;
};

const REASONS = ['replayed', 'combat_running', 'day_moved', 'stale'] as const;

const toEventRow = ({ actor, body }: RestEvent): EventRow => ({
  actor_kind: actor.kind,
  actor_user_id: actor.kind === 'person' ? actor.userId : null,
  actor_seat_id: actor.kind === 'companion' ? actor.seatId : null,
  kind: 'rest',
  visibility: 'all',
  body,
});

export function createServerRestStore(
  api: ServerRestApi,
  profiles: RuleProfiles,
  maxHitPointsOf: MaxHitPointsOf,
): RestStore {
  return {
    async campaignOf(campaignId) {
      const { data, error } = await api
        .from('campaigns')
        .select('owner_id, profile_id')
        .eq('id', campaignId)
        .maybeSingle();
      if (error) throw new Error('campaign lookup failed');
      return data ? { ownerId: data.owner_id, profileId: data.profile_id } : null;
    },

    async day(campaignId) {
      const { data, error } = await api
        .from('campaign_days')
        .select('day')
        .eq('campaign_id', campaignId)
        .maybeSingle();
      if (error) throw new Error('day lookup failed');
      return data?.day ?? 1;
    },

    async combatRunning(campaignId) {
      const { data, error } = await api
        .from('combats')
        .select('id')
        .eq('campaign_id', campaignId)
        .maybeSingle();
      if (error) throw new Error('combat lookup failed');
      return data !== null;
    },

    async boards(campaignId): Promise<readonly RestBoard[]> {
      const boards = rowsOf(
        await api.from('boards').select('id, version').eq('campaign_id', campaignId),
        'boards',
      );
      if (boards.length === 0) return [];
      const tokens = rowsOf(
        await api
          .from('tokens')
          .select(TOKEN_COLUMNS)
          .in(
            'board_id',
            boards.map(({ id }) => id),
          ),
        'tokens',
      );
      return boards.map(({ id, version }) => ({
        id,
        version,
        tokens: tokens.filter((row) => row.board_id === id).map(toToken),
      }));
    },

    async sheets(profileId, characterIds) {
      const profile = await profiles.load(profileId);
      const maxOf = maxHitPointsOf(profileId);
      if (!profile || !maxOf || characterIds.length === 0) return new Map();
      const rows = rowsOf(
        await api
          .from('characters')
          .select(SHEET_COLUMNS)
          .in('id', characterIds)
          .eq('profile_id', profileId),
        'sheet',
      );
      return new Map<string, RestSheet>(
        rows.flatMap((row): [string, RestSheet][] => {
          const character = sheetCharacter(row);
          return character
            ? [
                [
                  row.id,
                  {
                    updatedAt: row.updated_at,
                    hitPoints: character.hitPoints.current,
                    maxHitPoints: maxOf(character, profile),
                    temporaryHitPoints: character.hitPoints.temporary,
                  },
                ],
              ]
            : [];
        }),
      );
    },

    async spent(characterIds) {
      if (characterIds.length === 0) return new Map();
      const rows = rowsOf(
        await api
          .from('character_wear')
          .select('character_id, spent_hit_dice')
          .in('character_id', characterIds),
        'wear',
      );
      return new Map(rows.map((row) => [row.character_id, row.spent_hit_dice]));
    },

    async done(campaignId, requestKey) {
      const rows = rowsOf(
        await api
          .from('game_events')
          .select('seq')
          .eq('campaign_id', campaignId)
          .eq('request_key', requestKey)
          .limit(1),
        'record',
      );
      return rows.length > 0;
    },

    async apply(write: RestWrite): Promise<RestApplyResult> {
      const { data, error } = await api.rpc('rest_apply', {
        p_campaign: write.campaignId,
        p_request_key: write.requestKey,
        p_day: write.day,
        p_boards: write.boards.map(({ id, version, tokens }) => ({
          id,
          version,
          tokens: tokens.map(toTokenChange),
        })),
        p_sheets: write.sheets.map(({ characterId, updatedAt, current, temporary }) => ({
          character_id: characterId,
          updated_at: updatedAt,
          ...(current === undefined ? {} : { current }),
          ...(temporary === undefined ? {} : { temporary }),
        })),
        p_wear: write.wear.map(({ characterId, spentHitDice }) => ({
          character_id: characterId,
          spent_hit_dice: spentHitDice,
        })),
        p_event: toEventRow(write.event),
      });
      if (error || data === null) throw new Error('rest apply failed');
      if (data.applied && typeof data.day === 'number') return { applied: true, day: data.day };
      const reason = REASONS.find((known) => known === data.reason);
      if (reason === undefined) throw new Error('rest apply failed');
      return { applied: false, reason };
    },
  };
}

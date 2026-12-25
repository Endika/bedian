// Generated from src/infrastructure/supabase/serverRestStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import type { RestFacts } from '../../domain/mechanics/srd/restFacts.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type {
  NeedsMode,
  RestApplyResult,
  RestBoard,
  RestEvent,
  RestSheet,
  RestStore,
  RestWrite,
  ShortRestResult,
  ShortRestWrite,
  SpendResult,
  SpendWrite,
  SpentHitDice,
} from '../../server/rest/ports.ts';
import { AI_CAST_COLUMNS } from './aiCast.ts';
import { SHEET_COLUMNS, type SheetRow, sheetCharacter } from './characterSheet.ts';
import { toTokenChange } from './combatRows.ts';
import type { RuleProfiles } from './ruleProfiles.ts';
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
  visibility: RestEvent['visibility'];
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
    select(columns: 'short_rest'): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<{ short_rest: string[] }> };
    };
    select(columns: 'needs'): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<{ needs: NeedsMode }> };
    };
    select(columns: 'sleep_saves'): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<{ sleep_saves: boolean }> };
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
    select(columns: typeof WEAR_COLUMNS): {
      in(column: 'character_id', values: readonly string[]): Reply<WearRow[]>;
    };
    select(columns: 'character_id, sleepless_nights'): {
      in(
        column: 'character_id',
        values: readonly string[],
      ): Reply<{ character_id: string; sleepless_nights: number }[]>;
    };
  };
  from(table: 'seat_characters'): {
    select(columns: typeof AI_CAST_COLUMNS): {
      eq(
        column: 'campaign_seats.campaign_id',
        value: string,
      ): {
        eq(
          column: 'campaign_seats.controller',
          value: 'ai',
        ): Reply<{ seat_id: string; character_id: string }[]>;
      };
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
    fn: 'rest_long',
    args: {
      p_campaign: string;
      p_request_key: string;
      p_day: number;
      p_boards: readonly Json[];
      p_sheets: readonly Json[];
      p_wear: readonly Json[];
      p_event: EventRow;
      p_rested: readonly string[];
    },
  ): Reply<{ applied: boolean; day?: number; reason?: string }>;
  rpc(
    fn: 'rest_needs',
    args: { p_campaign: string; p_mode: NeedsMode },
  ): Reply<{ mode: NeedsMode }>;
  rpc(fn: 'rest_sleep', args: { p_campaign: string; p_on: boolean }): Reply<{ on: boolean }>;
  rpc(
    fn: 'rest_break',
    args: {
      p_campaign: string;
      p_request_key: string;
      p_day: number;
      p_window: readonly string[];
      p_event: EventRow;
      p_recovers: ShortRestWrite['recovers'];
    },
  ): Reply<{ applied: boolean; reason?: string }>;
  rpc(
    fn: 'rest_spend',
    args: {
      p_campaign: string;
      p_request_key: string;
      p_character: string;
      p_sides: number;
      p_limit: number;
      p_heal: number;
      p_max: number;
      p_event: EventRow;
    },
  ): Reply<{ spent: boolean; healed?: number; reason?: string }>;
};

/** What a service-role read of what hunger and thirst have done to characters asks for. */
const WEAR_COLUMNS =
  'character_id, days_without_food, hunger_levels, thirst_levels, empty_waterskins' as const;

type WearRow = {
  character_id: string;
  days_without_food: number;
  hunger_levels: number;
  thirst_levels: number;
  empty_waterskins: number;
};

const REASONS = ['replayed', 'combat_running', 'day_moved', 'stale'] as const;

const SHORT_REASONS = ['replayed', 'combat_running', 'day_moved'] as const;

const SPEND_REASONS = ['replayed', 'closed', 'unfit'] as const;

const toEventRow = ({ actor, visibility, body }: RestEvent): EventRow => ({
  actor_kind: actor.kind,
  actor_user_id: actor.kind === 'person' ? actor.userId : null,
  actor_seat_id: actor.kind === 'companion' ? actor.seatId : null,
  kind: 'rest',
  visibility,
  body,
});

/** How many of each item a character carries, however many stacks it is in. */
const carriedItems = ({ equipment }: Character): Record<string, number> => {
  const items: Record<string, number> = {};
  for (const { itemId, quantity } of equipment) items[itemId] = (items[itemId] ?? 0) + quantity;
  return items;
};

/** How a rule profile derives what a rest looks at of a sheet, or null for a profile this server does not know. */
export type RestFactsOf = (
  profileId: string,
) => ((character: Character, profile: RuleProfile) => RestFacts) | null;

export function createServerRestStore(
  api: ServerRestApi,
  profiles: RuleProfiles,
  factsOf: RestFactsOf,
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
      const factsFor = factsOf(profileId);
      if (!profile || !factsFor || characterIds.length === 0) return new Map();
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
          if (!character) return [];
          const { maxHitPoints, constitutionModifier, classDice, saveBonuses, counters } = factsFor(
            character,
            profile,
          );
          return [
            [
              row.id,
              {
                updatedAt: row.updated_at,
                hitPoints: character.hitPoints.current,
                maxHitPoints,
                temporaryHitPoints: character.hitPoints.temporary,
                constitutionModifier,
                classDice,
                saveBonuses,
                counters,
                items: carriedItems(character),
              },
            ],
          ];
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

    async needsMode(campaignId) {
      const { data, error } = await api
        .from('campaign_days')
        .select('needs')
        .eq('campaign_id', campaignId)
        .maybeSingle();
      if (error) throw new Error('needs lookup failed');
      return data?.needs ?? 'off';
    },

    async wear(characterIds) {
      if (characterIds.length === 0) return new Map();
      const rows = rowsOf(
        await api.from('character_wear').select(WEAR_COLUMNS).in('character_id', characterIds),
        'wear',
      );
      return new Map(
        rows.map((row) => [
          row.character_id,
          {
            daysWithoutFood: row.days_without_food,
            hungerLevels: row.hunger_levels,
            thirstLevels: row.thirst_levels,
            emptyWaterskins: row.empty_waterskins,
          },
        ]),
      );
    },

    async setNeeds(campaignId, mode) {
      const { data, error } = await api.rpc('rest_needs', { p_campaign: campaignId, p_mode: mode });
      if (error || data?.mode !== mode) throw new Error('needs change failed');
    },

    async sleepSaves(campaignId) {
      const { data, error } = await api
        .from('campaign_days')
        .select('sleep_saves')
        .eq('campaign_id', campaignId)
        .maybeSingle();
      if (error) throw new Error('sleep lookup failed');
      return data?.sleep_saves ?? false;
    },

    async sleepless(characterIds) {
      if (characterIds.length === 0) return new Map();
      const rows = rowsOf(
        await api
          .from('character_wear')
          .select('character_id, sleepless_nights')
          .in('character_id', characterIds),
        'wear',
      );
      return new Map(rows.map((row) => [row.character_id, row.sleepless_nights]));
    },

    async setSleepSaves(campaignId, on) {
      const { data, error } = await api.rpc('rest_sleep', { p_campaign: campaignId, p_on: on });
      if (error || data?.on !== on) throw new Error('sleep change failed');
    },

    async window(campaignId) {
      const { data, error } = await api
        .from('campaign_days')
        .select('short_rest')
        .eq('campaign_id', campaignId)
        .maybeSingle();
      if (error) throw new Error('window lookup failed');
      return data?.short_rest ?? [];
    },

    async companions(campaignId) {
      const { data, error } = await api
        .from('seat_characters')
        .select(AI_CAST_COLUMNS)
        .eq('campaign_seats.campaign_id', campaignId)
        .eq('campaign_seats.controller', 'ai');
      if (error || data === null) throw new Error('companions lookup failed');
      return data.map((row) => ({ characterId: row.character_id, seatId: row.seat_id }));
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
      const { data, error } = await api.rpc('rest_long', {
        p_campaign: write.campaignId,
        p_request_key: write.requestKey,
        p_day: write.day,
        p_boards: write.boards.map(({ id, version, tokens }) => ({
          id,
          version,
          tokens: tokens.map(toTokenChange),
        })),
        p_sheets: write.sheets.map(({ characterId, updatedAt, current, temporary, take }) => ({
          character_id: characterId,
          updated_at: updatedAt,
          ...(current === undefined ? {} : { current }),
          ...(temporary === undefined ? {} : { temporary }),
          ...(take === undefined ? {} : { take }),
        })),
        p_wear: write.wear.map(({ characterId, spentHitDice, needs, sleeplessNights }) => ({
          character_id: characterId,
          ...(spentHitDice === undefined ? {} : { spent_hit_dice: spentHitDice }),
          ...(sleeplessNights === undefined ? {} : { sleepless_nights: sleeplessNights }),
          ...(needs === undefined
            ? {}
            : {
                days_without_food: needs.daysWithoutFood,
                hunger_levels: needs.hungerLevels,
                thirst_levels: needs.thirstLevels,
                empty_waterskins: needs.emptyWaterskins,
              }),
        })),
        p_event: toEventRow(write.event),
        p_rested: write.recovered,
      });
      if (error || data === null) throw new Error('rest apply failed');
      if (data.applied && typeof data.day === 'number') return { applied: true, day: data.day };
      const reason = REASONS.find((known) => known === data.reason);
      if (reason === undefined) throw new Error('rest apply failed');
      return { applied: false, reason };
    },

    async openShort(write: ShortRestWrite): Promise<ShortRestResult> {
      const { data, error } = await api.rpc('rest_break', {
        p_campaign: write.campaignId,
        p_request_key: write.requestKey,
        p_day: write.day,
        p_window: write.window,
        p_event: toEventRow(write.event),
        p_recovers: write.recovers,
      });
      if (error || data === null) throw new Error('short rest failed');
      if (data.applied) return { applied: true };
      const reason = SHORT_REASONS.find((known) => known === data.reason);
      if (reason === undefined) throw new Error('short rest failed');
      return { applied: false, reason };
    },

    async spend(write: SpendWrite): Promise<SpendResult> {
      const { data, error } = await api.rpc('rest_spend', {
        p_campaign: write.campaignId,
        p_request_key: write.requestKey,
        p_character: write.characterId,
        p_sides: write.sides,
        p_limit: write.limit,
        p_heal: write.heal,
        p_max: write.maxHitPoints,
        p_event: toEventRow(write.event),
      });
      if (error || data === null) throw new Error('spend failed');
      if (data.spent && typeof data.healed === 'number')
        return { spent: true, healed: data.healed };
      const reason = SPEND_REASONS.find((known) => known === data.reason);
      if (reason === undefined) throw new Error('spend failed');
      return { spent: false, reason };
    },
  };
}

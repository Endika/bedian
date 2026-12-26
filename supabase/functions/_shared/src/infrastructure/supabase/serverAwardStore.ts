// Generated from src/infrastructure/supabase/serverAwardStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AwardStore } from '../../server/ai/award.ts';
import { SHEET_COLUMNS, type SheetRow, sheetCharacter } from './characterSheet.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

const OWNED_COLUMNS = `${SHEET_COLUMNS}, owner_id` as const;
const SEAT_COLUMNS = 'character_id, campaign_seats!inner(campaign_id)';

/** The slice of a service-role Supabase client that writes what a character of a table carries. */
export type ServerAwardApi = {
  from(table: 'seat_characters'): {
    select(columns: typeof SEAT_COLUMNS): {
      eq(
        column: 'character_id',
        value: string,
      ): {
        eq(
          column: 'campaign_seats.campaign_id',
          value: string,
        ): { maybeSingle(): Reply<{ character_id: string }> };
      };
    };
  };
  from(table: 'characters'): {
    select(columns: typeof OWNED_COLUMNS): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<SheetRow & { owner_id: string }> };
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
    fn: 'character_award',
    args: {
      p_campaign: string;
      p_request_key: string;
      p_sheet: unknown;
      p_body: unknown;
      p_caster?: string;
    },
  ): Reply<string>;
};

export function createServerAwardStore(api: ServerAwardApi): AwardStore {
  return {
    async sheet(campaignId, characterId) {
      const [seat, sheet] = await Promise.all([
        api
          .from('seat_characters')
          .select(SEAT_COLUMNS)
          .eq('character_id', characterId)
          .eq('campaign_seats.campaign_id', campaignId)
          .maybeSingle(),
        api.from('characters').select(OWNED_COLUMNS).eq('id', characterId).maybeSingle(),
      ]);
      if (seat.error || sheet.error) throw new Error('award sheet lookup failed');
      const character = sheet.data && sheetCharacter(sheet.data);
      if (seat.data === null || !character) return null;
      const {
        profile_id: profileId,
        updated_at: updatedAt,
        owner_id: ownerId,
      } = sheet.data as SheetRow & {
        owner_id: string;
      };
      return { character, profileId, ownerId, updatedAt };
    },

    async done(campaignId, requestKey) {
      const { data, error } = await api
        .from('game_events')
        .select('seq')
        .eq('campaign_id', campaignId)
        .eq('request_key', requestKey)
        .limit(1);
      if (error || data === null) throw new Error('award lookup failed');
      return data.length > 0;
    },

    async write({ campaignId, requestKey, character, updatedAt, line, concentrates, castBy }) {
      const { data, error } = await api.rpc('character_award', {
        p_campaign: campaignId,
        p_request_key: requestKey,
        p_sheet: {
          character_id: character.id,
          updated_at: updatedAt,
          coins: character.coins,
          equipment: character.equipment,
          keepsakes: character.keepsakes ?? [],
          spent_slots: character.spentSlots ?? {},
          ...(concentrates && {
            concentration: { spell_id: concentrates.spellId, level: concentrates.level },
          }),
        },
        p_body: { who: [character.name], ...line },
        ...(castBy !== undefined && { p_caster: castBy }),
      });
      if (error || (data !== 'written' && data !== 'stale')) throw new Error('award failed');
      return data;
    },
  };
}

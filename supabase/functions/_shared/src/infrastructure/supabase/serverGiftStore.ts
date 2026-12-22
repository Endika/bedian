// Generated from src/infrastructure/supabase/serverGiftStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { HomebrewItem } from '../../domain/character/Homebrew.ts';
import { homebrewContent } from '../../domain/mechanics/homebrewAtTable.ts';
import type { GiftStore } from '../../server/ai/homebrewGift.ts';
import { SHEET_COLUMNS, type SheetRow, sheetCharacter } from './characterSheet.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/** What `homebrew_give` raises when the character has too many items to take. */
const TOO_MANY = '54000';

const SEAT_COLUMNS = 'campaign_seats!inner(campaigns!inner(title, profile_id))';

export type GiftSeatRow = {
  campaign_seats: { campaigns: { title: string; profile_id: string } };
};

/** The slice of a service-role Supabase client that gives an item to a character. */
export type ServerGiftApi = {
  from(table: 'seat_characters'): {
    select(columns: typeof SEAT_COLUMNS): {
      eq(
        column: 'character_id',
        value: string,
      ): {
        eq(
          column: 'campaign_seats.campaign_id',
          value: string,
        ): { maybeSingle(): Reply<GiftSeatRow> };
      };
    };
  };
  from(table: 'characters'): {
    select(columns: typeof SHEET_COLUMNS): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<SheetRow> };
    };
  };
  rpc(
    fn: 'homebrew_give',
    args: {
      p_campaign: string;
      p_character: string;
      p_grant: string;
      p_item: HomebrewItem;
      p_content: string;
    },
  ): Reply<null>;
};

export function createServerGiftStore(api: ServerGiftApi): GiftStore {
  return {
    async recipient(campaignId, characterId) {
      const [seat, sheet] = await Promise.all([
        api
          .from('seat_characters')
          .select(SEAT_COLUMNS)
          .eq('character_id', characterId)
          .eq('campaign_seats.campaign_id', campaignId)
          .maybeSingle(),
        api.from('characters').select(SHEET_COLUMNS).eq('id', characterId).maybeSingle(),
      ]);
      if (seat.error || sheet.error) throw new Error('gift recipient lookup failed');
      const character = sheet.data && sheetCharacter(sheet.data);
      if (seat.data === null || !character) return null;
      const { title, profile_id } = seat.data.campaign_seats.campaigns;
      return {
        name: character.name,
        level: character.classes.reduce((sum, one) => sum + one.level, 0),
        profileId: profile_id,
        campaignTitle: title,
      };
    },

    async give(campaignId, characterId, item) {
      const { error } = await api.rpc('homebrew_give', {
        p_campaign: campaignId,
        p_character: characterId,
        p_grant: item.id,
        p_item: item,
        p_content: homebrewContent(item),
      });
      if (error?.code === TOO_MANY) return 'too_many_gifts';
      if (error) throw new Error('homebrew gift failed');
      return 'given';
    },
  };
}

// Generated from src/infrastructure/supabase/serverCastRoster.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TokenTraits } from '../../domain/board/TokenTraits.ts';
import type { Character } from '../../domain/character/Character.ts';
import { defaultPortraitOf } from '../../domain/character/defaultPortrait.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { CastRoster } from '../../server/board/ports.ts';
import { SHEET_COLUMNS, type SheetRow, sheetCharacter } from './characterSheet.ts';
import type { RuleProfiles } from './serverSceneSource.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

type CastRow = { character_id: string; campaign_seats: { user_id: string | null } };

const SHEET_AND_PORTRAIT_COLUMNS = `${SHEET_COLUMNS}, portrait_asset_id` as const;

const CAST_COLUMNS = 'character_id, campaign_seats!inner(campaign_id, user_id)';

/**
 * The slice of a service-role Supabase client that reads who is cast and with which sheet. It bypasses
 * row level security: the sheets never reach the web, only what the board takes from them.
 */
export type ServerCastApi = {
  from(table: 'seat_characters'): {
    select(columns: typeof CAST_COLUMNS): {
      eq(
        column: 'campaign_seats.campaign_id',
        value: string,
      ): { in(column: 'character_id', values: readonly string[]): Reply<CastRow[]> };
    };
  };
  from(table: 'campaigns'): {
    select(columns: 'profile_id, owner_id'): {
      eq(
        column: 'id',
        value: string,
      ): { maybeSingle(): Reply<{ profile_id: string; owner_id: string }> };
    };
  };
  from(table: 'characters'): {
    select(columns: typeof SHEET_AND_PORTRAIT_COLUMNS): {
      in(
        column: 'id',
        values: readonly string[],
      ): {
        eq(
          column: 'profile_id',
          value: string,
        ): Reply<(SheetRow & { portrait_asset_id: string | null })[]>;
      };
    };
  };
};

/** How a rule profile reads the token of a character, or null for a profile this server does not know. */
export type TraitsOf = (
  profileId: string,
) => ((character: Character, profile: RuleProfile) => TokenTraits) | null;

const failed = (): never => {
  throw new Error('cast lookup failed');
};

export function createServerCastRoster(
  api: ServerCastApi,
  profiles: RuleProfiles,
  traitsOf: TraitsOf,
): CastRoster {
  return {
    async castOf(campaignId, characterIds) {
      const { data: campaign, error } = await api
        .from('campaigns')
        .select('profile_id, owner_id')
        .eq('id', campaignId)
        .maybeSingle();
      if (error) return failed();
      const profile = campaign && (await profiles.load(campaign.profile_id));
      const traits = campaign && traitsOf(campaign.profile_id);
      if (!campaign || !profile || !traits) return [];

      const { data: cast, error: castError } = await api
        .from('seat_characters')
        .select(CAST_COLUMNS)
        .eq('campaign_seats.campaign_id', campaignId)
        .in('character_id', characterIds);
      if (castError || cast === null) return failed();
      const { data: sheets, error: sheetsError } = await api
        .from('characters')
        .select(SHEET_AND_PORTRAIT_COLUMNS)
        .in(
          'id',
          cast.map((row) => row.character_id),
        )
        .eq('profile_id', campaign.profile_id);
      if (sheetsError || sheets === null) return failed();

      return sheets.flatMap((row) => {
        const character = sheetCharacter(row);
        const seat = cast.find((entry) => entry.character_id === row.id);
        return character && seat
          ? [
              {
                characterId: row.id,
                name: character.name,
                ownerId: seat.campaign_seats.user_id ?? campaign.owner_id,
                traits: traits(character, profile),
                portraitAssetId: row.portrait_asset_id,
                defaultPortrait: defaultPortraitOf(character),
              },
            ]
          : [];
      });
    },
  };
}

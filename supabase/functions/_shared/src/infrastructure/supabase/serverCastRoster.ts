// Generated from src/infrastructure/supabase/serverCastRoster.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { fromRecord } from '../../application/character/characterDto.ts';
import type { TokenTraits } from '../../domain/board/TokenTraits.ts';
import type { Character } from '../../domain/character/Character.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { CastRoster } from '../../server/board/ports.ts';
import type { RuleProfiles } from './serverSceneSource.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

type CastRow = { character_id: string; campaign_seats: { user_id: string | null } };

type SheetRow = {
  id: string;
  profile_id: string;
  schema_version: number;
  data: unknown;
  updated_at: string;
};

const CAST_COLUMNS = 'character_id, campaign_seats!inner(campaign_id, user_id)';
const SHEET_COLUMNS = 'id, profile_id, schema_version, data, updated_at';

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
    select(columns: typeof SHEET_COLUMNS): {
      in(
        column: 'id',
        values: readonly string[],
      ): { eq(column: 'profile_id', value: string): Reply<SheetRow[]> };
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
        .select(SHEET_COLUMNS)
        .in(
          'id',
          cast.map((row) => row.character_id),
        )
        .eq('profile_id', campaign.profile_id);
      if (sheetsError || sheets === null) return failed();

      return sheets.flatMap((row) => {
        const stored = fromRecord({
          id: row.id,
          profileId: row.profile_id,
          schemaVersion: row.schema_version,
          data: row.data,
          updatedAt: row.updated_at,
        });
        const seat = cast.find((entry) => entry.character_id === row.id);
        return stored && seat
          ? [
              {
                characterId: row.id,
                name: stored.character.name,
                ownerId: seat.campaign_seats.user_id ?? campaign.owner_id,
                traits: traits(stored.character, profile),
              },
            ]
          : [];
      });
    },
  };
}

// Generated from src/infrastructure/supabase/serverPartyVitals.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { fromRecord } from '../../application/character/characterDto.ts';
import type { HitPoints } from '../../domain/board/hitPoints.ts';
import type { Character } from '../../domain/character/Character.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { PartyVitals } from '../../server/board/ports.ts';
import type { RuleProfiles } from './serverSceneSource.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

type SheetRow = {
  id: string;
  profile_id: string;
  schema_version: number;
  data: unknown;
  updated_at: string;
};

const SHEET_COLUMNS = 'id, profile_id, schema_version, data, updated_at';

/**
 * The slice of a service-role Supabase client that reads the sheets of the party and writes what is
 * left of their hit points. It bypasses row level security: only the board function builds it.
 */
export type ServerVitalsApi = {
  from(table: 'characters'): {
    select(columns: typeof SHEET_COLUMNS): {
      in(
        column: 'id',
        values: readonly string[],
      ): { eq(column: 'profile_id', value: string): Reply<SheetRow[]> };
    };
  };
  /** Answers whether the character was there. */
  rpc(
    fn: 'character_set_hit_points',
    args: { p_character_id: string; p_current: number },
  ): Reply<boolean>;
};

/** How a rule profile works out the most hit points of a character, or null for a profile this server does not know. */
export type MaxHitPointsOf = (
  profileId: string,
) => ((character: Character, profile: RuleProfile) => number) | null;

export function createServerPartyVitals(
  api: ServerVitalsApi,
  profiles: RuleProfiles,
  maxHitPointsOf: MaxHitPointsOf,
): PartyVitals {
  return {
    async of(profileId, characterIds) {
      const profile = await profiles.load(profileId);
      const maxOf = maxHitPointsOf(profileId);
      if (!profile || !maxOf) return new Map();
      const { data, error } = await api
        .from('characters')
        .select(SHEET_COLUMNS)
        .in('id', characterIds)
        .eq('profile_id', profileId);
      if (error || data === null) throw new Error('sheet lookup failed');
      return new Map<string, HitPoints>(
        data.flatMap((row): [string, HitPoints][] => {
          const stored = fromRecord({
            id: row.id,
            profileId: row.profile_id,
            schemaVersion: row.schema_version,
            data: row.data,
            updatedAt: row.updated_at,
          });
          return stored
            ? [
                [
                  row.id,
                  {
                    current: stored.character.hitPoints.current,
                    max: maxOf(stored.character, profile),
                  },
                ],
              ]
            : [];
        }),
      );
    },
    async setCurrent(characterId, current) {
      const { data, error } = await api.rpc('character_set_hit_points', {
        p_character_id: characterId,
        p_current: current,
      });
      if (error || data === null) return { ok: false, error: 'unavailable' };
      return data ? { ok: true } : { ok: false, error: 'not_found' };
    },
  };
}

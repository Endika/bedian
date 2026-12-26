// Generated from src/infrastructure/supabase/serverPartyVitals.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { HitPoints } from '../../domain/board/hitPoints.ts';
import type { Character } from '../../domain/character/Character.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { PartyVitals } from '../../server/board/ports.ts';
import { SHEET_COLUMNS, type SheetRow, sheetCharacter } from './characterSheet.ts';
import type { RuleProfiles } from './ruleProfiles.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/** Bypasses RLS: only the board function builds it. */
export type ServerVitalsApi = {
  from(table: 'characters'): {
    select(columns: typeof SHEET_COLUMNS): {
      in(
        column: 'id',
        values: readonly string[],
      ): { eq(column: 'profile_id', value: string): Reply<SheetRow[]> };
    };
  };
  /** Returns whether the character was there. */
  rpc(
    fn: 'character_set_hit_points',
    args: { p_character_id: string; p_current: number },
  ): Reply<boolean>;
};

/** Null for a profile this server does not know. */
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
          const character = sheetCharacter(row);
          return character
            ? [[row.id, { current: character.hitPoints.current, max: maxOf(character, profile) }]]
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

// Generated from src/infrastructure/supabase/serverFighters.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { Character } from '../../domain/character/Character.ts';
import type { CharacterCombatStats } from '../../domain/mechanics/srd/combatStats.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { Fighter, Fighters } from '../../server/combat/ports.ts';
import { SHEET_COLUMNS, type SheetRow, sheetCharacter } from './characterSheet.ts';
import type { RuleProfiles } from './serverSceneSource.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/**
 * The slice of a service-role Supabase client that reads the sheets of the characters in a fight. It bypasses
 * row level security: only the combat function builds it.
 */
export type ServerFightersApi = {
  from(table: 'characters'): {
    select(columns: typeof SHEET_COLUMNS): {
      in(
        column: 'id',
        values: readonly string[],
      ): { eq(column: 'profile_id', value: string): Reply<SheetRow[]> };
    };
  };
};

/** How a rule profile reads a character for a fight, or null for a profile this server does not know. */
export type CombatStatsOf = (
  profileId: string,
) => ((character: Character, profile: RuleProfile) => CharacterCombatStats) | null;

/** A creature the rules know nothing of rolls its d20 as it comes and makes one attack. */
const PLAIN: Fighter = { initiativeModifier: 0, attacksPerAction: 1 };

/**
 * The fighters of a campaign: a character from its sheet, a creature of the bestiary from its stat block, and any
 * other token plain. A sheet that cannot be read leaves its character plain.
 */
export function createServerFighters(
  api: ServerFightersApi,
  profiles: RuleProfiles,
  statsOf: CombatStatsOf,
): Fighters {
  async function sheetsOf(
    profileId: string,
    tokens: readonly BoardToken[],
    profile: RuleProfile,
  ): Promise<ReadonlyMap<string, Fighter>> {
    const stats = statsOf(profileId);
    const ids = tokens.flatMap(({ characterId }) => (characterId ? [characterId] : []));
    if (!stats || ids.length === 0) return new Map();
    const { data, error } = await api
      .from('characters')
      .select(SHEET_COLUMNS)
      .in('id', ids)
      .eq('profile_id', profileId);
    if (error || data === null) throw new Error('sheet lookup failed');
    return new Map(
      data.flatMap((row): [string, Fighter][] => {
        const character = sheetCharacter(row);
        return character ? [[row.id, stats(character, profile)]] : [];
      }),
    );
  }

  return {
    async of(profileId, tokens) {
      const profile = await profiles.load(profileId);
      const sheets = profile ? await sheetsOf(profileId, tokens, profile) : new Map();
      const creature = (monsterId: string | null): Fighter => {
        const found = profile?.monsters.find(({ id }) => id === monsterId);
        return found
          ? {
              initiativeModifier: found.initiative.modifier,
              attacksPerAction: found.attacksPerAction,
            }
          : PLAIN;
      };
      return new Map(
        tokens.map(({ id, characterId, monsterId }): [string, Fighter] => [
          id,
          characterId === null ? creature(monsterId) : (sheets.get(characterId) ?? PLAIN),
        ]),
      );
    },
  };
}

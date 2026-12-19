// Generated from src/infrastructure/supabase/serverSkillBonuses.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { skillBonuses } from '../../domain/mechanics/srd/skillBonuses.ts';
import type { SkillBonusSource } from '../../server/board/ports.ts';
import { SHEET_COLUMNS, sheetCharacter } from './characterSheet.ts';
import type { ServerVitalsApi } from './serverPartyVitals.ts';
import type { RuleProfiles } from './serverSceneSource.ts';

/**
 * The skill bonuses of a token as the rules of the SRD work them out: from the sheet of its character,
 * from the stat block of its creature, or 0 in every skill when it has neither. A sheet that is not there
 * or cannot be read, or a profile that is not known, is a failure: a bonus guessed without it would be
 * written as a failed check.
 */
export function createServerSkillBonuses(
  api: Pick<ServerVitalsApi, 'from'>,
  profiles: RuleProfiles,
): SkillBonusSource {
  return {
    async of(profileId, { characterId, monsterId }) {
      const profile = await profiles.load(profileId);
      if (!profile) throw new Error('profile unknown');
      if (characterId !== null) {
        const { data, error } = await api
          .from('characters')
          .select(SHEET_COLUMNS)
          .in('id', [characterId])
          .eq('profile_id', profileId);
        const character = error || !data?.[0] ? null : sheetCharacter(data[0]);
        if (!character) throw new Error('sheet unreadable');
        return skillBonuses(profile, { sheet: character });
      }
      const creature = profile.monsters.find(({ id }) => id === monsterId);
      return skillBonuses(profile, creature ? { creature } : {});
    },
  };
}

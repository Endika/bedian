// Generated from src/infrastructure/supabase/serverSkillBonuses.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import { deriveStats } from '../../domain/character/deriveStats.ts';
import { checkBonuses } from '../../domain/mechanics/checkBonuses.ts';
import { skillBonuses } from '../../domain/mechanics/srd/skillBonuses.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { CheckBonusSource } from '../../server/ai/gmToolRunner.ts';
import type { SkillBonusSource } from '../../server/board/ports.ts';
import { SHEET_COLUMNS, sheetCharacter } from './characterSheet.ts';
import type { RuleProfiles } from './ruleProfiles.ts';
import type { ServerVitalsApi } from './serverPartyVitals.ts';

type SheetApi = Pick<ServerVitalsApi, 'from'>;

/** The sheet of a character of a rule profile. Throws when it is not there or cannot be read. */
async function sheetOf(api: SheetApi, profileId: string, characterId: string): Promise<Character> {
  const { data, error } = await api
    .from('characters')
    .select(SHEET_COLUMNS)
    .in('id', [characterId])
    .eq('profile_id', profileId);
  const character = error || !data?.[0] ? null : sheetCharacter(data[0]);
  if (!character) throw new Error('sheet unreadable');
  return character;
}

async function profileOf(profiles: RuleProfiles, profileId: string): Promise<RuleProfile> {
  const profile = await profiles.load(profileId);
  if (!profile) throw new Error('profile unknown');
  return profile;
}

/** What a character adds to each check, as its sheet says; a sheet or a profile that cannot be read is a failure. */
export function createServerCheckBonuses(api: SheetApi, profiles: RuleProfiles): CheckBonusSource {
  return {
    async of(profileId, characterId) {
      const profile = await profileOf(profiles, profileId);
      return checkBonuses(deriveStats(await sheetOf(api, profileId, characterId), profile));
    },
  };
}

/**
 * The skill bonuses of a token as the rules of the SRD work them out: from the sheet of its character,
 * from the stat block of its creature, or 0 in every skill when it has neither. A sheet that is not there
 * or cannot be read, or a profile that is not known, is a failure: a bonus guessed without it would be
 * written as a failed check.
 */
export function createServerSkillBonuses(api: SheetApi, profiles: RuleProfiles): SkillBonusSource {
  return {
    async of(profileId, { characterId, monsterId }) {
      const profile = await profileOf(profiles, profileId);
      if (characterId !== null) {
        return skillBonuses(profile, { sheet: await sheetOf(api, profileId, characterId) });
      }
      const creature = profile.monsters.find(({ id }) => id === monsterId);
      return skillBonuses(profile, creature ? { creature } : {});
    },
  };
}

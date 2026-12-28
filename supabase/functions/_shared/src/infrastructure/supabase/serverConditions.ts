// Generated from src/infrastructure/supabase/serverConditions.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  CONCENTRATING,
  INNATE_SORCERY,
  RAGING,
  SURRENDERED,
} from '../../domain/board/tokenConditions.ts';
import type { ConditionCatalog } from '../../server/board/ports.ts';
import type { RuleProfiles } from './ruleProfiles.ts';

/** Exhaustion is left out, as a token counts its levels apart. */
export const createServerConditions = (profiles: RuleProfiles): ConditionCatalog => ({
  async idsOf(profileId) {
    const profile = await profiles.load(profileId);
    if (!profile) return null;
    const ofTheRules = profile.conditions.map(({ id }) => id).filter((id) => id !== 'exhaustion');
    return [...ofTheRules, SURRENDERED, RAGING, INNATE_SORCERY, CONCENTRATING];
  },
});

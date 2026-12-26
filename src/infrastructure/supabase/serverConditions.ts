import { CONCENTRATING, RAGING, SURRENDERED } from '../../domain/board/tokenConditions';
import type { ConditionCatalog } from '../../server/board/ports';
import type { RuleProfiles } from './ruleProfiles';

/** The conditions of the rule profiles the server knows; exhaustion is left out, as a token counts its levels apart. After them come the surrender, the rage and the concentration. */
export const createServerConditions = (profiles: RuleProfiles): ConditionCatalog => ({
  async idsOf(profileId) {
    const profile = await profiles.load(profileId);
    if (!profile) return null;
    const ofTheRules = profile.conditions.map(({ id }) => id).filter((id) => id !== 'exhaustion');
    return [...ofTheRules, SURRENDERED, RAGING, CONCENTRATING];
  },
});

import type { ConditionCatalog } from '../../server/board/ports';
import type { RuleProfiles } from './serverSceneSource';

/** The conditions of the rule profiles the server knows; exhaustion is left out, as a token counts its levels apart. */
export const createServerConditions = (profiles: RuleProfiles): ConditionCatalog => ({
  async idsOf(profileId) {
    const profile = await profiles.load(profileId);
    return profile?.conditions.map(({ id }) => id).filter((id) => id !== 'exhaustion') ?? null;
  },
});

import type { ProfileSource } from '../../application/character/wizard/ProfileSource';
import type { RuleProfiles } from '../supabase/serverSceneSource';

export const SRD_PROFILE_ID = 'srd-5.2';

/** The SRD is the only profile there is; a profile with house rules adds its case here. */
export const createSrdRuleProfiles = (srd: ProfileSource): RuleProfiles => ({
  load: async (profileId) => (profileId === SRD_PROFILE_ID ? srd.load() : null),
});

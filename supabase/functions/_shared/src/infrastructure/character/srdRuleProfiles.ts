// Generated from src/infrastructure/character/srdRuleProfiles.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ProfileSource } from '../../application/character/wizard/ProfileSource.ts';
import type { RuleProfiles } from '../supabase/serverSceneSource.ts';

export const SRD_PROFILE_ID = 'srd-5.2';

/** The SRD is the only profile there is; a profile with house rules adds its case here. */
export const createSrdRuleProfiles = (srd: ProfileSource): RuleProfiles => ({
  load: async (profileId) => (profileId === SRD_PROFILE_ID ? srd.load() : null),
});

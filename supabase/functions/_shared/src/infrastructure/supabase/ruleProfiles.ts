// Generated from src/infrastructure/supabase/ruleProfiles.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';

/** Where the rules of a campaign come from; null for a profile that has none. */
export type RuleProfiles = {
  load(profileId: string): Promise<RuleProfile | null>;
};

// Generated from src/infrastructure/supabase/ruleProfiles.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';

/** Null for a profile that has no rules. */
export type RuleProfiles = {
  load(profileId: string): Promise<RuleProfile | null>;
};

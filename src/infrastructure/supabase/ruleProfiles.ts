import type { RuleProfile } from '../../domain/rules/RuleProfile';

/** Null for a profile that has no rules. */
export type RuleProfiles = {
  load(profileId: string): Promise<RuleProfile | null>;
};

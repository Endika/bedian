import type { RuleProfile } from '../../domain/rules/RuleProfile';

/** Where the rules of a campaign come from; null for a profile that has none. */
export type RuleProfiles = {
  load(profileId: string): Promise<RuleProfile | null>;
};

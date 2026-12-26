import type { Character } from '../character/Character';
import type { DerivedStats } from '../character/DerivedStats';
import type { RuleProfile } from '../rules/RuleProfile';

/**
 * Must be pure and deterministic, never throw on a character the profile can work out, and refuse
 * the rest with `CharacterRulesError`.
 */
export interface DerivationPolicy {
  derive(character: Character, profile: RuleProfile): DerivedStats;
}

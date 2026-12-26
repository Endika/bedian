// Generated from src/domain/mechanics/DerivationPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../character/Character.ts';
import type { DerivedStats } from '../character/DerivedStats.ts';
import type { RuleProfile } from '../rules/RuleProfile.ts';

/**
 * Must be pure and deterministic, never throw on a character the profile can work out, and refuse
 * the rest with `CharacterRulesError`.
 */
export interface DerivationPolicy {
  derive(character: Character, profile: RuleProfile): DerivedStats;
}

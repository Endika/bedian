// Generated from src/domain/character/deriveStats.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type MechanicsRegistry, standardMechanics } from '../mechanics/MechanicsRegistry.ts';
import type { RuleProfile } from '../rules/RuleProfile.ts';
import type { Character } from './Character.ts';
import type { DerivedStats } from './DerivedStats.ts';

/** The numbers of the sheet, by the derivation of the mechanics the profile plays by. */
export function deriveStats(
  character: Character,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): DerivedStats {
  return mechanics.forProfile(profile).derivation.derive(character, profile);
}

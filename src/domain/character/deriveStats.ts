import { type MechanicsRegistry, standardMechanics } from '../mechanics/MechanicsRegistry';
import type { RuleProfile } from '../rules/RuleProfile';
import type { Character } from './Character';
import type { DerivedStats } from './DerivedStats';

/** The numbers of the sheet, by the derivation of the mechanics the profile plays by. */
export function deriveStats(
  character: Character,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): DerivedStats {
  return mechanics.forProfile(profile).derivation.derive(character, profile);
}

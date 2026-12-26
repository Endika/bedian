import { type MechanicsRegistry, standardMechanics } from '../mechanics/MechanicsRegistry';
import type { RuleProfile } from '../rules/RuleProfile';
import type { Character } from './Character';
import type { ValidationIssue } from './ValidationIssue';

export function validateCreation(
  character: Character,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): ValidationIssue[] {
  return mechanics.forProfile(profile).advancement.validateCreation(character, profile);
}

import { type MechanicsRegistry, standardMechanics } from '../mechanics/MechanicsRegistry';
import type { RuleProfile } from '../rules/RuleProfile';
import type { Character } from './Character';
import type { ValidationIssue } from './ValidationIssue';

/**
 * What is wrong with the character as a new character, by the advancement of the mechanics the
 * profile plays by. The character is valid when none of the issues is blocking (`isBlocking`); the
 * warnings, such as a proficiency taken twice, are for the player to see and do not stop it.
 */
export function validateCreation(
  character: Character,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): ValidationIssue[] {
  return mechanics.forProfile(profile).advancement.validateCreation(character, profile);
}

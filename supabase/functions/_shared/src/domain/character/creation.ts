// Generated from src/domain/character/creation.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type MechanicsRegistry, standardMechanics } from '../mechanics/MechanicsRegistry.ts';
import type { RuleProfile } from '../rules/RuleProfile.ts';
import type { Character } from './Character.ts';
import type { ValidationIssue } from './ValidationIssue.ts';

export function validateCreation(
  character: Character,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): ValidationIssue[] {
  return mechanics.forProfile(profile).advancement.validateCreation(character, profile);
}

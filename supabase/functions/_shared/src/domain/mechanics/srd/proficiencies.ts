// Generated from src/domain/mechanics/srd/proficiencies.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { featProficiencies } from './featChoices.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

/** The skills the character is proficient in, from its background, its species and its picks. */
export function proficientSkillIds(resolved: ResolvedCharacter): Set<string> {
  const { character, background, speciesPicks } = resolved;
  return new Set([
    ...background.skillProficiencies,
    ...speciesPicks.skillIds,
    ...character.proficiencies.skillIds,
    ...featProficiencies(resolved).skillIds,
  ]);
}

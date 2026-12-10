import { featProficiencies } from './featChoices';
import type { ResolvedCharacter } from './resolveCharacter';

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

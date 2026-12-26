import { featProficiencies } from './featChoices';
import type { ResolvedCharacter } from './resolveCharacter';

export function proficientSkillIds(resolved: ResolvedCharacter): Set<string> {
  const { character, background, speciesPicks } = resolved;
  return new Set([
    ...background.skillProficiencies,
    ...speciesPicks.skillIds,
    ...character.proficiencies.skillIds,
    ...featProficiencies(resolved).skillIds,
  ]);
}

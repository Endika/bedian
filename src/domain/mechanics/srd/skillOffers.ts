import type { CharacterClass } from '../../rules/RuleProfile';
import type { ChoiceOf } from './featureRequests';
import { proficientSkillIds } from './proficiencies';
import type { ResolvedCharacter } from './resolveCharacter';

/** The skills a choice of skills offers: those of its pool, narrowed by the skills the choice names. */
export function offeredSkillIds(
  choice: ChoiceOf<'skill'>,
  resolved: ResolvedCharacter,
  definition: CharacterClass,
): string[] {
  const { pool } = choice;
  const sources = {
    'class-skills': definition.skillChoices.options,
    any: resolved.profile.skills.map(({ id }) => id),
    proficient: [...proficientSkillIds(resolved)],
  };
  return sources[pool.source].filter((id) => pool.skillIds === null || pool.skillIds.includes(id));
}

// Generated from src/domain/mechanics/srd/skillOffers.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CharacterClass } from '../../rules/RuleProfile.ts';
import type { ChoiceOf } from './featureRequests.ts';
import { proficientSkillIds } from './proficiencies.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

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

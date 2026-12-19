// Generated from src/domain/mechanics/srd/skillBonuses.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import type { Monster, RuleProfile } from '../../rules/RuleProfile.ts';
import { abilityModifiers, finalAbilityScores } from './abilityScores.ts';
import { activeEffects } from './effects.ts';
import { resolveCharacter } from './resolveCharacter.ts';
import { skills } from './skills.ts';

/** Who the bonuses are of: a character sheet, a creature of the bestiary, or nobody (a token with neither). */
export type SkillSubject =
  | { readonly sheet: Character }
  | { readonly creature: Monster }
  | Record<string, never>;

/**
 * The bonus of every skill of the profile, by skill id. A sheet gives what the sheet derives; a
 * creature, what its stat block lists and, for the skills it does not list, the modifier of their
 * ability; nobody, 0 in every skill.
 */
export function skillBonuses(
  profile: RuleProfile,
  subject: SkillSubject,
): ReadonlyMap<string, number> {
  if ('sheet' in subject) return sheetBonuses(subject.sheet, profile);
  if ('creature' in subject) return creatureBonuses(subject.creature, profile);
  return new Map(profile.skills.map(({ id }) => [id, 0]));
}

function sheetBonuses(character: Character, profile: RuleProfile): ReadonlyMap<string, number> {
  const resolved = resolveCharacter(character, profile);
  const effects = activeEffects(resolved);
  const modifiers = abilityModifiers(finalAbilityScores(resolved, effects));
  const proficiencyBonus = profile.proficiencyBonusByLevel[resolved.totalLevel - 1] as number;
  return new Map(
    skills(resolved, modifiers, proficiencyBonus, effects).map(({ skillId, bonus }) => [
      skillId,
      bonus,
    ]),
  );
}

function creatureBonuses(creature: Monster, profile: RuleProfile): ReadonlyMap<string, number> {
  const listed = new Map(creature.skills.map(({ skillId, bonus }) => [skillId, bonus]));
  const modifiers = new Map(
    creature.abilities.map(({ abilityId, modifier }) => [abilityId, modifier]),
  );
  return new Map(
    profile.skills.map(({ id, ability }) => [
      id,
      listed.get(id) ?? (modifiers.get(ability) as number),
    ]),
  );
}

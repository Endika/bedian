import type { Character } from '../../character/Character';
import type { Monster, RuleProfile } from '../../rules/RuleProfile';
import { abilityModifiers, finalAbilityScores } from './abilityScores';
import { activeEffects } from './effects';
import { resolveCharacter } from './resolveCharacter';
import { skills } from './skills';

/** `{}` is nobody: a token with neither. */
export type SkillSubject =
  { readonly sheet: Character } | { readonly creature: Monster } | Record<string, never>;

/**
 * A creature takes what its stat block lists, else the ability modifier; nobody, 0 in every skill.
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

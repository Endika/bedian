// Generated from src/domain/mechanics/srd/skills.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SavingThrowStats, SkillProficiency, SkillStats } from '../../character/DerivedStats.ts';
import { MechanicsError } from '../MechanicsError.ts';
import type { AbilityModifiers } from './abilityScores.ts';
import { type ActiveEffect, effectsOfKind } from './effects.ts';
import { proficientSkillIds } from './proficiencies.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

const PASSIVE_BASE = 10;

export function savingThrows(
  { firstClass, profile }: ResolvedCharacter,
  modifiers: AbilityModifiers,
  proficiencyBonus: number,
  effects: readonly ActiveEffect[],
): SavingThrowStats[] {
  const granted = effectsOfKind(effects, 'save-proficiency').map(({ effect }) => effect.abilities);
  const aura = effectsOfKind(effects, 'save-bonus').reduce(
    (sum, { effect }) => sum + Math.max(effect.minimum, modifiers[effect.ability]),
    0,
  );
  return profile.abilities.map(({ id }) => {
    const proficient =
      firstClass.definition.savingThrows.includes(id) ||
      granted.some((abilities) => abilities === 'all' || abilities.includes(id));
    return {
      abilityId: id,
      proficient,
      bonus: modifiers[id] + (proficient ? proficiencyBonus : 0) + aura,
    };
  });
}

export function skills(
  resolved: ResolvedCharacter,
  modifiers: AbilityModifiers,
  proficiencyBonus: number,
  effects: readonly ActiveEffect[],
): SkillStats[] {
  const { character, profile } = resolved;
  const proficient = proficientSkillIds(resolved);
  const expert = new Set(character.proficiencies.expertiseSkillIds);
  const half = effectsOfKind(effects, 'half-proficiency-unskilled').length > 0;
  const skillBonuses = effectsOfKind(effects, 'skill-bonus').map(({ effect }) => effect);
  const bonusOf: Record<SkillProficiency, number> = {
    none: 0,
    half: Math.floor(proficiencyBonus / 2),
    proficient: proficiencyBonus,
    expertise: proficiencyBonus * 2,
  };
  return profile.skills.map(({ id, ability }) => {
    let proficiency: SkillProficiency = half ? 'half' : 'none';
    if (expert.has(id)) {
      proficiency = 'expertise';
    } else if (proficient.has(id)) {
      proficiency = 'proficient';
    }
    return {
      skillId: id,
      abilityId: ability,
      proficiency,
      bonus:
        modifiers[ability] +
        bonusOf[proficiency] +
        skillBonuses
          .filter(({ skillIds }) => skillIds.includes(id))
          .reduce((sum, bonus) => sum + Math.max(bonus.minimum, modifiers[bonus.ability]), 0),
    };
  });
}

export function passivePerception(skillStats: readonly SkillStats[]): number {
  const perception = skillStats.find(({ skillId }) => skillId === 'perception');
  if (perception === undefined) {
    throw new MechanicsError(
      'The profile has no "perception" skill to work out passive Perception',
    );
  }
  return PASSIVE_BASE + perception.bonus;
}

/**
 * Initiative is a Dexterity check without a skill: Alert adds the proficiency bonus. Jack of All
 * Trades does not apply, as it is for checks of a skill.
 */
export function initiative(
  modifiers: AbilityModifiers,
  proficiencyBonus: number,
  effects: readonly ActiveEffect[],
): number {
  const added = effectsOfKind(effects, 'initiative').map(({ effect }) =>
    effect.add === 'proficiency' ? proficiencyBonus : Math.floor(proficiencyBonus / 2),
  );
  return modifiers.dex + Math.max(0, ...added);
}

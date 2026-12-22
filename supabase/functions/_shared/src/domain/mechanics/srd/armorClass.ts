// Generated from src/domain/mechanics/srd/armorClass.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ArmorClassStats } from '../../character/DerivedStats.ts';
import { hasPower, wornHomebrew } from '../../character/Homebrew.ts';
import type { Armor, ArmorCategory, OptionGrants } from '../../rules/RuleProfile.ts';
import type { AbilityModifiers } from './abilityScores.ts';
import { type ActiveEffect, effectsOfKind } from './effects.ts';
import { multiclassEntry } from './multiclass.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

const BASE_ARMOR_CLASS = 10;

/** The armor categories a character is trained in: all of the first class, what multiclassing gives for the rest, and what the options it picked grant. */
export function trainedCategories({
  firstClass,
  classes,
  profile,
  featureOptions,
}: ResolvedCharacter): ReadonlySet<ArmorCategory> {
  const granted = classes
    .slice(1)
    .flatMap(
      ({ levels }) => multiclassEntry(profile, levels.classId).proficiencies.armorCategories,
    );
  const fromOptions = featureOptions
    .map(({ option }) => option.grants)
    .filter((grants): grants is OptionGrants => grants !== undefined)
    .flatMap(({ armorCategories }) => armorCategories);
  return new Set([...firstClass.definition.armorProficiencies, ...granted, ...fromOptions]);
}

/** Heavy armor takes no Dexterity at all, even a penalty. */
function dexterityBonus(armor: Armor, dexterity: number): number {
  if (armor.category === 'heavy') {
    return 0;
  }
  return armor.dexCap === null ? dexterity : Math.min(dexterity, armor.dexCap);
}

/**
 * The armor class: worn armor, or 10 plus Dexterity without it, or the unarmored defense of a
 * feature when it gives more; a shield adds to it if the character is trained with shields, and
 * features add to worn armor. What a homebrew item adds counts however the character is dressed.
 */
export function armorClass(
  resolved: ResolvedCharacter,
  modifiers: AbilityModifiers,
  effects: readonly ActiveEffect[],
): ArmorClassStats {
  const { bodyArmor, shield } = resolved;
  const shieldBonus =
    shield !== null && trainedCategories(resolved).has('shield') ? shield.baseAc : 0;
  const base: ArmorClassStats =
    bodyArmor === null
      ? { value: BASE_ARMOR_CLASS + modifiers.dex, source: 'unarmored' }
      : { value: bodyArmor.baseAc + dexterityBonus(bodyArmor, modifiers.dex), source: 'armor' };
  const defenses: ArmorClassStats[] = effectsOfKind(effects, 'unarmored-ac')
    .map(({ effect }) => effect)
    .filter(({ allowsShield }) => bodyArmor === null && (shield === null || allowsShield))
    .map(({ abilities }) => ({
      value:
        BASE_ARMOR_CLASS + modifiers.dex + abilities.reduce((sum, id) => sum + modifiers[id], 0),
      source: 'unarmored-defense',
    }));
  const best = defenses.reduce((top, defense) => (defense.value > top.value ? defense : top), base);
  const bonus = effectsOfKind(effects, 'ac-bonus')
    .map(({ effect }) => effect)
    .filter(({ when }) => when === 'always' || bodyArmor !== null)
    .reduce((sum, { value }) => sum + value, 0);
  const homebrew = wornHomebrew(resolved.character.homebrew)
    .filter(hasPower)
    .flatMap((item) => item.effects)
    .reduce((sum, effect) => sum + (effect.kind === 'armor-class' ? effect.bonus : 0), 0);
  return { value: best.value + shieldBonus + bonus + homebrew, source: best.source };
}

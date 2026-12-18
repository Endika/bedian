// Generated from src/domain/mechanics/srd/weaponAttacks.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { WeaponAttackStats } from '../../character/DerivedStats.ts';
import type { OptionGrants, Weapon, WeaponCategory } from '../../rules/RuleProfile.ts';
import { metersToFeet } from '../../shared/units.ts';
import type { AbilityModifiers } from './abilityScores.ts';
import { type ActiveEffect, effectsOfKind } from './effects.ts';
import { multiclassEntry } from './multiclass.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

const UNARMED_STRIKE_ID = 'unarmed-strike';
const UNARMED_STRIKE_NAME = 'Ataque sin armas';
const MELEE_REACH_FEET = 5;
const REACH_PROPERTY_FEET = 5;

/** The weapons the character is trained with: whole categories, and single weapons. */
export function weaponTraining({
  firstClass,
  classes,
  profile,
  featureOptions,
  character,
}: ResolvedCharacter): { categories: WeaponCategory[]; weaponIds: string[] } {
  const grants = featureOptions
    .map(({ option }) => option.grants)
    .filter((found): found is OptionGrants => found !== undefined);
  const others = classes.slice(1).map(({ levels }) => multiclassEntry(profile, levels.classId));
  const { categories, weaponIds } = firstClass.definition.weaponProficiencies;
  return {
    categories: [
      ...new Set([
        ...categories,
        ...others.flatMap(({ proficiencies }) => proficiencies.weaponCategories),
        ...grants.flatMap((granted) => granted.weaponCategories),
      ]),
    ],
    weaponIds: [...new Set([...weaponIds, ...character.proficiencies.weaponIds])],
  };
}

const withModifier = (dice: string, modifier: number): string => {
  if (modifier === 0) {
    return dice;
  }
  return `${dice}${modifier > 0 ? '+' : ''}${modifier}`;
};

function feetOrNull(metres: number | null): number | null {
  return metres === null ? null : metersToFeet(metres);
}

function weaponAttack(
  weapon: Weapon,
  modifiers: AbilityModifiers,
  proficiencyBonus: number,
  trained: boolean,
): WeaponAttackStats {
  const finesse = weapon.properties.includes('finesse');
  const base = weapon.ranged ? modifiers.dex : modifiers.str;
  const modifier = finesse ? Math.max(modifiers.str, modifiers.dex) : base;
  const range = weapon.range ?? weapon.thrownRange;
  return {
    weaponId: weapon.id,
    name: weapon.name,
    bonus: modifier + (trained ? proficiencyBonus : 0),
    damage: withModifier(weapon.damage, modifier),
    damageTypeId: weapon.damageType,
    ranged: weapon.ranged,
    reachFeet: weapon.ranged
      ? null
      : MELEE_REACH_FEET + (weapon.properties.includes('reach') ? REACH_PROPERTY_FEET : 0),
    normalFeet: feetOrNull(range === null ? null : range.normal),
    longFeet: feetOrNull(range === null ? null : range.long),
    light: weapon.properties.includes('light'),
  };
}

/** The attack of a body: Strength plus proficiency to hit, and 1 plus Strength of bludgeoning damage. */
function unarmedStrike(modifiers: AbilityModifiers, proficiencyBonus: number): WeaponAttackStats {
  return {
    weaponId: UNARMED_STRIKE_ID,
    name: UNARMED_STRIKE_NAME,
    bonus: modifiers.str + proficiencyBonus,
    damage: String(Math.max(0, 1 + modifiers.str)),
    damageTypeId: 'bludgeoning',
    ranged: false,
    reachFeet: MELEE_REACH_FEET,
    normalFeet: null,
    longFeet: null,
    light: false,
  };
}

/** One attack for each weapon equipped, in the order of the equipment, and the unarmed strike last. */
export function weaponAttacks(
  resolved: ResolvedCharacter,
  modifiers: AbilityModifiers,
  proficiencyBonus: number,
): WeaponAttackStats[] {
  const { character, profile } = resolved;
  const training = weaponTraining(resolved);
  const wielded = character.equipment
    .filter(({ equipped }) => equipped)
    .flatMap(({ itemId }) => profile.weapons.filter(({ id }) => id === itemId));
  return [
    ...wielded.map((weapon) =>
      weaponAttack(
        weapon,
        modifiers,
        proficiencyBonus,
        training.categories.includes(weapon.category) || training.weaponIds.includes(weapon.id),
      ),
    ),
    unarmedStrike(modifiers, proficiencyBonus),
  ];
}

/** The attacks of the Attack action: one, or the most any feature gives. */
export function attacksPerAction(effects: readonly ActiveEffect[]): number {
  return Math.max(1, ...effectsOfKind(effects, 'extra-attack').map(({ effect }) => effect.attacks));
}

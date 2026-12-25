// Generated from src/domain/mechanics/srd/weaponAttacks.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { WeaponAttackStats } from '../../character/DerivedStats.ts';
import { type HomebrewItem, hasPower, wornHomebrew } from '../../character/Homebrew.ts';
import type { OptionGrants, Weapon, WeaponCategory } from '../../rules/RuleProfile.ts';
import { metersToFeet } from '../../shared/units.ts';
import type { AbilityModifiers } from './abilityScores.ts';
import { type ActiveEffect, effectsOfKind } from './effects.ts';
import { isMonkWeapon, martialArtsDie } from './martialArts.ts';
import { multiclassEntry } from './multiclass.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

export const UNARMED_STRIKE_ID = 'unarmed-strike';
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

const withModifier = (dice: string, modifier: number): string =>
  modifier === 0 ? dice : `${dice}${modifier.toLocaleString('en', { signDisplay: 'always' })}`;

function feetOrNull(metres: number | null): number | null {
  return metres === null ? null : metersToFeet(metres);
}

const byStrength = (weapon: Weapon, modifiers: AbilityModifiers): boolean =>
  weapon.properties.includes('finesse') ? modifiers.str >= modifiers.dex : !weapon.ranged;

/** How a weapon is handled: the ability it uses, what that adds, and the dice of its damage. */
type Handling = { byStrength: boolean; modifier: number; dice: string };

/** Martial Arts lets a monk use the better of Strength and Dexterity, and its die in place of a smaller one. */
function handlingOf(weapon: Weapon, modifiers: AbilityModifiers, artsDie: number | null): Handling {
  const artful = artsDie !== null && isMonkWeapon(weapon);
  const strong = artful ? modifiers.str >= modifiers.dex : byStrength(weapon, modifiers);
  const faces = Number(/^1d(\d+)$/.exec(weapon.damage)?.[1] ?? 0);
  return {
    byStrength: strong,
    modifier: strong ? modifiers.str : modifiers.dex,
    dice: artful && artsDie > faces ? `1d${artsDie}` : weapon.damage,
  };
}

function weaponAttack(
  weapon: Weapon,
  handling: Handling,
  proficiencyBonus: number,
  trained: boolean,
): WeaponAttackStats {
  const { modifier, dice } = handling;
  const range = weapon.range ?? weapon.thrownRange;
  return {
    weaponId: weapon.id,
    name: weapon.name,
    bonus: modifier + (trained ? proficiencyBonus : 0),
    damage: withModifier(dice, modifier),
    damageTypeId: weapon.damageType,
    ranged: weapon.ranged,
    byStrength: handling.byStrength,
    sneaky: weapon.ranged || weapon.properties.includes('finesse'),
    reachFeet: weapon.ranged
      ? null
      : MELEE_REACH_FEET + (weapon.properties.includes('reach') ? REACH_PROPERTY_FEET : 0),
    normalFeet: feetOrNull(range === null ? null : range.normal),
    longFeet: feetOrNull(range === null ? null : range.long),
    light: weapon.properties.includes('light'),
  };
}

/** The attack of a homebrew item: the one of the weapon it is made from, with its name and what it adds while it has uses. */
function homebrewAttack(
  item: HomebrewItem,
  weapon: Weapon,
  { dice, modifier }: Handling,
  base: WeaponAttackStats,
): WeaponAttackStats {
  const effects = item.effects.filter(() => hasPower(item));
  const added = effects.reduce(
    (sum, effect) => sum + (effect.kind === 'attack' ? effect.bonus : 0),
    0,
  );
  const extraDamage = effects.flatMap((effect) =>
    effect.kind === 'damage'
      ? [
          {
            dice: effect.dice,
            damageTypeId: effect.damageTypeId ?? weapon.damageType,
            against: effect.against,
          },
        ]
      : [],
  );
  return {
    ...base,
    weaponId: item.id,
    name: item.name,
    bonus: base.bonus + added,
    damage: withModifier(dice, modifier + added),
    ...(extraDamage.length === 0 ? {} : { extraDamage }),
  };
}

/**
 * The attack of a body: Strength plus proficiency to hit, and 1 plus Strength of bludgeoning damage; a monk rolls its die
 * and may use Dexterity.
 */
function unarmedStrike(
  { str, dex }: AbilityModifiers,
  proficiencyBonus: number,
  artsDie: number | null,
): WeaponAttackStats {
  const strong = artsDie === null || str >= dex;
  const modifier = strong ? str : dex;
  return {
    weaponId: UNARMED_STRIKE_ID,
    name: UNARMED_STRIKE_NAME,
    bonus: modifier + proficiencyBonus,
    damage:
      artsDie === null ? String(Math.max(0, 1 + modifier)) : withModifier(`1d${artsDie}`, modifier),
    damageTypeId: 'bludgeoning',
    ranged: false,
    byStrength: strong,
    sneaky: false,
    reachFeet: MELEE_REACH_FEET,
    normalFeet: null,
    longFeet: null,
    light: false,
  };
}

/** One attack for each weapon equipped, in the order of the equipment, then the homebrew ones, and the unarmed strike last. */
export function weaponAttacks(
  resolved: ResolvedCharacter,
  modifiers: AbilityModifiers,
  proficiencyBonus: number,
): WeaponAttackStats[] {
  const { character, profile } = resolved;
  const training = weaponTraining(resolved);
  const artsDie = martialArtsDie(resolved);
  const handled = (weapon: Weapon) => handlingOf(weapon, modifiers, artsDie);
  const attackWith = (weapon: Weapon) =>
    weaponAttack(
      weapon,
      handled(weapon),
      proficiencyBonus,
      training.categories.includes(weapon.category) || training.weaponIds.includes(weapon.id),
    );
  const weaponsOf = (itemId: string) => profile.weapons.filter(({ id }) => id === itemId);
  return [
    ...character.equipment
      .filter(({ equipped }) => equipped)
      .flatMap(({ itemId }) => weaponsOf(itemId).map(attackWith)),
    ...wornHomebrew(character.homebrew).flatMap((item) =>
      weaponsOf(item.baseItemId).map((weapon) =>
        homebrewAttack(item, weapon, handled(weapon), attackWith(weapon)),
      ),
    ),
    unarmedStrike(modifiers, proficiencyBonus, artsDie),
  ];
}

/** The attacks of the Attack action: one, or the most any feature gives. */
export function attacksPerAction(effects: readonly ActiveEffect[]): number {
  return Math.max(1, ...effectsOfKind(effects, 'extra-attack').map(({ effect }) => effect.attacks));
}

// Generated from src/domain/mechanics/srd/combatStats.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import type { ClassFeature } from '../../character/ClassFeatures.ts';
import type { AbilityStats, WeaponAttackStats } from '../../character/DerivedStats.ts';
import { homebrewEffects } from '../../character/Homebrew.ts';
import type { RuleProfile } from '../../rules/RuleProfile.ts';
import { characterAtTable, type HomebrewTable } from '../homebrewAtTable.ts';
import { divineSpark, rageDamage, sneakAttack } from './classFeatures.ts';
import { activeEffects, effectsOfKind } from './effects.ts';
import { resolveCharacter } from './resolveCharacter.ts';
import { turnFeatures } from './speciesFeatures.ts';
import { srdDerivation } from './srdDerivation.ts';
import { srdHomebrew } from './srdHomebrew.ts';

export type CharacterCombatStats = {
  initiativeModifier: number;
  attacksPerAction: number;
  armorClass: number;
  /** The unarmed strike is last. */
  weaponAttacks: readonly WeaponAttackStats[];
  savingThrows: readonly { abilityId: string; bonus: number }[];
  saveAdvantages: readonly string[];
  conditionSaveAdvantages: readonly string[];
  /** Rerolls a 1 on a d20. */
  rerollsOnes: boolean;
  /** Damage that would leave it at 0 may leave it at 1. */
  endures: boolean;
  resistances: readonly string[];
  creatureTypeId: string;
  features: readonly ClassFeature[];
  /** For attacks made with Strength. */
  rageDamage: number;
  divineSpark: string | undefined;
  sneakAttack: string | undefined;
};

const modifierOf = (abilities: readonly AbilityStats[], ability: AbilityStats['id']): number =>
  (abilities.find(({ id }) => id === ability) as AbilityStats).modifier;

/** Every species is one. */
const CHARACTER_TYPE = 'humanoid';

export function srdCombatStats(
  sheet: Character,
  profile: RuleProfile,
  table: HomebrewTable,
): CharacterCombatStats {
  const character = characterAtTable(sheet, table, srdHomebrew, profile);
  const { initiative, attacksPerAction, armorClass, weaponAttacks, savingThrows, abilities } =
    srdDerivation.derive(character, profile);
  const worn = homebrewEffects(character.homebrew);
  const innate = activeEffects(resolveCharacter(character, profile));
  return {
    initiativeModifier: initiative,
    attacksPerAction,
    armorClass: armorClass.value,
    weaponAttacks,
    savingThrows: savingThrows.map(({ abilityId, bonus }) => ({ abilityId, bonus })),
    saveAdvantages: [
      ...effectsOfKind(innate, 'save-advantage').flatMap(({ effect }) => effect.abilities),
      ...worn.flatMap((effect) =>
        effect.kind === 'advantage' && effect.on.kind === 'save' ? [effect.on.abilityId] : [],
      ),
    ],
    conditionSaveAdvantages: effectsOfKind(innate, 'condition-save-advantage').map(
      ({ effect }) => effect.conditionId,
    ),
    rerollsOnes: effectsOfKind(innate, 'reroll-ones').length > 0,
    endures: effectsOfKind(innate, 'endures').length > 0,
    resistances: [
      ...effectsOfKind(innate, 'resistance').map(({ effect }) => effect.damageTypeId),
      ...worn.flatMap((effect) => (effect.kind === 'resistance' ? [effect.damageTypeId] : [])),
    ],
    creatureTypeId: CHARACTER_TYPE,
    features: turnFeatures(character, profile, (ability) => modifierOf(abilities, ability)),
    rageDamage: rageDamage(character, profile),
    divineSpark: divineSpark(character, profile, modifierOf(abilities, 'wis')),
    sneakAttack: sneakAttack(character, profile),
  };
}

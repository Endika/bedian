// Generated from src/domain/mechanics/srd/combatStats.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import type { WeaponAttackStats } from '../../character/DerivedStats.ts';
import type { RuleProfile } from '../../rules/RuleProfile.ts';
import { srdDerivation } from './srdDerivation.ts';

/** What a character brings to a fight that its token does not hold. */
export type CharacterCombatStats = {
  /** What is added to its initiative roll. */
  initiativeModifier: number;
  attacksPerAction: number;
  armorClass: number;
  /** One attack for each weapon equipped, and the unarmed strike last. */
  weaponAttacks: readonly WeaponAttackStats[];
  /** What it adds to a saving throw of each ability. */
  savingThrows: readonly { abilityId: string; bonus: number }[];
};

/** What the SRD derives from a sheet for a fight. */
export function srdCombatStats(character: Character, profile: RuleProfile): CharacterCombatStats {
  const { initiative, attacksPerAction, armorClass, weaponAttacks, savingThrows } =
    srdDerivation.derive(character, profile);
  return {
    initiativeModifier: initiative,
    attacksPerAction,
    armorClass: armorClass.value,
    weaponAttacks,
    savingThrows: savingThrows.map(({ abilityId, bonus }) => ({ abilityId, bonus })),
  };
}

// Generated from src/domain/mechanics/srd/combatStats.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import type { RuleProfile } from '../../rules/RuleProfile.ts';
import { srdDerivation } from './srdDerivation.ts';

/** What a character brings to a fight that its token does not hold. */
export type CharacterCombatStats = {
  /** What is added to its initiative roll. */
  initiativeModifier: number;
  attacksPerAction: number;
};

/** The initiative and the attacks per action the SRD derives from a sheet. */
export function srdCombatStats(character: Character, profile: RuleProfile): CharacterCombatStats {
  const { initiative, attacksPerAction } = srdDerivation.derive(character, profile);
  return { initiativeModifier: initiative, attacksPerAction };
}

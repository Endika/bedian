import type { Character } from '../../character/Character';
import type { RuleProfile } from '../../rules/RuleProfile';
import { srdDerivation } from './srdDerivation';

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

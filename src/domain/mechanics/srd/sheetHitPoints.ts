import type { Character } from '../../character/Character';
import type { RuleProfile } from '../../rules/RuleProfile';
import { srdDerivation } from './srdDerivation';

/** The most hit points a character has under the SRD, as its sheet derives them. */
export const srdMaxHitPoints = (character: Character, profile: RuleProfile): number =>
  srdDerivation.derive(character, profile).maxHitPoints;

import type { Character } from '../../character/Character';
import type { RuleProfile } from '../../rules/RuleProfile';
import { srdDerivation } from './srdDerivation';

export const srdMaxHitPoints = (character: Character, profile: RuleProfile): number =>
  srdDerivation.derive(character, profile).maxHitPoints;

import type { Character } from '../../character/Character';
import type { AbilityStats } from '../../character/DerivedStats';
import type { RuleProfile } from '../../rules/RuleProfile';
import type { ClassHitDie } from '../RestPolicy';
import { resolveCharacter } from './resolveCharacter';
import { srdDerivation } from './srdDerivation';

/** What a rest looks at of a character's sheet that the rules derive from it. */
export type RestFacts = {
  maxHitPoints: number;
  constitutionModifier: number;
  /** The die and the levels of each class, as the rules resolve them. */
  classDice: readonly ClassHitDie[];
};

/** What the SRD derives from a sheet for a rest. */
export function srdRestFacts(character: Character, profile: RuleProfile): RestFacts {
  const { maxHitPoints, abilities } = srdDerivation.derive(character, profile);
  return {
    maxHitPoints,
    constitutionModifier: (abilities.find(({ id }) => id === 'con') as AbilityStats).modifier,
    classDice: resolveCharacter(character, profile).classes.map(({ levels, definition }) => ({
      level: levels.level,
      die: definition.hitDie,
    })),
  };
}

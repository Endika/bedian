import type { Character } from '../../character/Character';
import type { FeatureCounter } from '../../character/ClassFeatures';
import type { AbilityStats } from '../../character/DerivedStats';
import type { RuleProfile } from '../../rules/RuleProfile';
import type { ClassHitDie } from '../RestPolicy';
import { resolveCharacter } from './resolveCharacter';
import { turnFeatures } from './speciesFeatures';
import { srdDerivation } from './srdDerivation';

export type RestFacts = {
  maxHitPoints: number;
  constitutionModifier: number;
  saveBonuses: Readonly<Record<string, number>>;
  classDice: readonly ClassHitDie[];
  counters: readonly FeatureCounter[];
};

export function srdRestFacts(character: Character, profile: RuleProfile): RestFacts {
  const { maxHitPoints, abilities, savingThrows } = srdDerivation.derive(character, profile);
  const modifierOf = (abilityId: string) =>
    (abilities.find(({ id }) => id === abilityId) as AbilityStats).modifier;
  return {
    maxHitPoints,
    constitutionModifier: modifierOf('con'),
    saveBonuses: Object.fromEntries(savingThrows.map(({ abilityId, bonus }) => [abilityId, bonus])),
    classDice: resolveCharacter(character, profile).classes.map(({ levels, definition }) => ({
      level: levels.level,
      die: definition.hitDie,
    })),
    counters: turnFeatures(character, profile, modifierOf).flatMap(({ counter }) =>
      counter === null ? [] : [counter],
    ),
  };
}

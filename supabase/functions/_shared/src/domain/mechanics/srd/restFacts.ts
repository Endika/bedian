// Generated from src/domain/mechanics/srd/restFacts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import type { FeatureCounter } from '../../character/ClassFeatures.ts';
import type { AbilityStats } from '../../character/DerivedStats.ts';
import type { RuleProfile } from '../../rules/RuleProfile.ts';
import type { ClassHitDie } from '../RestPolicy.ts';
import { resolveCharacter } from './resolveCharacter.ts';
import { turnFeatures } from './speciesFeatures.ts';
import { srdDerivation } from './srdDerivation.ts';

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

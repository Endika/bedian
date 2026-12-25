// Generated from src/domain/mechanics/srd/restFacts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import type { FeatureCounter } from '../../character/ClassFeatures.ts';
import type { AbilityStats } from '../../character/DerivedStats.ts';
import type { RuleProfile } from '../../rules/RuleProfile.ts';
import type { ClassHitDie } from '../RestPolicy.ts';
import { classFeatures } from './classFeatures.ts';
import { resolveCharacter } from './resolveCharacter.ts';
import { srdDerivation } from './srdDerivation.ts';

/** What a rest looks at of a character's sheet that the rules derive from it. */
export type RestFacts = {
  maxHitPoints: number;
  constitutionModifier: number;
  /** What the sheet adds to the saving throw of each ability. */
  saveBonuses: Readonly<Record<string, number>>;
  /** The die and the levels of each class, as the rules resolve them. */
  classDice: readonly ClassHitDie[];
  /** What it counts between rests. */
  counters: readonly FeatureCounter[];
};

/** What the SRD derives from a sheet for a rest. */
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
    counters: classFeatures(character, profile, modifierOf('cha')).flatMap(({ counter }) =>
      counter === null ? [] : [counter],
    ),
  };
}

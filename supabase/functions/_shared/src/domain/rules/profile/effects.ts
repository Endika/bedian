// Generated from src/domain/rules/profile/effects.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from './basics.ts';

/** A class level it works from. */
interface EffectCondition {
  /** Character level for a source that is not a class feature. */
  readonly minClassLevel?: number;
}

/**
 * A number a source changes on the sheet: the mechanics decide what each kind does, the data which
 * sources have it.
 */
export type Effect = EffectCondition &
  (
    | {
        readonly kind: 'max-hp';
        readonly perLevel: number;
        /** Per class level of the source, or character level. */
        readonly scope: 'character' | 'class';
      }
    | {
        readonly kind: 'speed';
        /** Not while wearing `unless`; `armor` includes shields. */
        readonly addMetres: number;
        readonly unless: 'heavy-armor' | 'armor';
      }
    | {
        /** Metres the class table column adds at the class level. */
        readonly kind: 'speed-column';
        readonly progressionId: string;
        readonly unless: 'heavy-armor' | 'armor';
      }
    | { readonly kind: 'base-speed'; readonly metres: number }
    | {
        readonly kind: 'ac-bonus';
        readonly value: number;
        /** `armored` is with body armor. */
        readonly when: 'armored' | 'always';
      }
    | {
        /** 10 + Dexterity + these, with no armor. */
        readonly kind: 'unarmored-ac';
        readonly abilities: readonly AbilityId[];
        readonly allowsShield: boolean;
      }
    | { readonly kind: 'initiative'; readonly add: 'proficiency' | 'half-proficiency' }
    | { readonly kind: 'half-proficiency-unskilled' }
    /** A character with several has the most. */
    | { readonly kind: 'extra-attack'; readonly attacks: number }
    | {
        /** On top of the class table's. */
        readonly kind: 'extra-cantrips';
        readonly count: number;
        /** Null for the class that has the effect. */
        readonly listClassId: string | null;
      }
    | {
        readonly kind: 'ability-increase';
        readonly abilities: readonly AbilityId[];
        readonly value: number;
        readonly max: number;
      }
    | { readonly kind: 'save-proficiency'; readonly abilities: readonly AbilityId[] | 'all' }
    | {
        /** The ability modifier, at least `minimum`, to every saving throw. */
        readonly kind: 'save-bonus';
        readonly ability: AbilityId;
        readonly minimum: number;
      }
    | {
        /** The ability modifier, at least `minimum`, to these skills' checks. */
        readonly kind: 'skill-bonus';
        readonly skillIds: readonly string[];
        readonly ability: AbilityId;
        readonly minimum: number;
      }
    | { readonly kind: 'resistance'; readonly damageTypeId: string }
    | { readonly kind: 'save-advantage'; readonly abilities: readonly AbilityId[] }
    /** To avoid or end the condition. */
    | { readonly kind: 'condition-save-advantage'; readonly conditionId: string }
    /** A 1 on a d20 is rerolled and the new roll stands. */
    | { readonly kind: 'reroll-ones' }
    /** Damage that would leave it at 0 and not dead leaves it at 1, once between long rests. */
    | { readonly kind: 'endures' }
  );

/** By source id: class or subclass feature, option, species trait, lineage option or feat. */
export interface SourceEffects {
  readonly id: string;
  readonly effects: readonly Effect[];
}

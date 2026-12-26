// Generated from src/domain/rules/profile/effects.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from './basics.ts';

/** What an effect needs besides its source: a class level it only works from. */
interface EffectCondition {
  /** The level in the class of the source (the character level for a source that is not a class feature). */
  readonly minClassLevel?: number;
}

/**
 * A number a feature, trait, lineage or feat changes on the sheet. The mechanics of the profile
 * decide what each kind does; the data says which sources have it.
 */
export type Effect = EffectCondition &
  (
    | {
        readonly kind: 'max-hp';
        readonly perLevel: number;
        /** Per level of the class of the source, or per character level. */
        readonly scope: 'character' | 'class';
      }
    | {
        readonly kind: 'speed';
        /** Metres added unless wearing heavy armor, or any armor or shield. */
        readonly addMetres: number;
        readonly unless: 'heavy-armor' | 'armor';
      }
    | {
        /** Metres the class table column adds at the class level, unless wearing heavy armor, or any armor or shield. */
        readonly kind: 'speed-column';
        readonly progressionId: string;
        readonly unless: 'heavy-armor' | 'armor';
      }
    | { readonly kind: 'base-speed'; readonly metres: number }
    | {
        readonly kind: 'ac-bonus';
        readonly value: number;
        /** `armored` is with body armor worn. */
        readonly when: 'armored' | 'always';
      }
    | {
        /** 10 plus Dexterity plus these abilities, when no armor is worn. */
        readonly kind: 'unarmored-ac';
        readonly abilities: readonly AbilityId[];
        readonly allowsShield: boolean;
      }
    | { readonly kind: 'initiative'; readonly add: 'proficiency' | 'half-proficiency' }
    | { readonly kind: 'half-proficiency-unskilled' }
    /** The attacks of the Attack action; a character with several of these has the most. */
    | { readonly kind: 'extra-attack'; readonly attacks: number }
    | {
        /** Cantrips known on top of those of the class table. */
        readonly kind: 'extra-cantrips';
        readonly count: number;
        /** The class whose list the cantrips come from; null for the list of the class that has the effect. */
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
        /** A bonus equal to the modifier of the ability, at least `minimum`, to every saving throw. */
        readonly kind: 'save-bonus';
        readonly ability: AbilityId;
        readonly minimum: number;
      }
    | {
        /** A bonus equal to the modifier of the ability, at least `minimum`, to the checks of these skills. */
        readonly kind: 'skill-bonus';
        readonly skillIds: readonly string[];
        readonly ability: AbilityId;
        readonly minimum: number;
      }
    /** Half of the damage of the type. */
    | { readonly kind: 'resistance'; readonly damageTypeId: string }
    | { readonly kind: 'save-advantage'; readonly abilities: readonly AbilityId[] }
    /** Advantage on the saving throws that avoid the condition or end it. */
    | { readonly kind: 'condition-save-advantage'; readonly conditionId: string }
    /** A 1 on a d20 is rolled again, and the new roll stands. */
    | { readonly kind: 'reroll-ones' }
    /** Damage that would leave it at 0 and not dead leaves it at 1, once between long rests. */
    | { readonly kind: 'endures' }
  );

/** The effects of a source, by its id: a class or subclass feature, an option of one, a species trait, a lineage option or a feat. */
export interface SourceEffects {
  readonly id: string;
  readonly effects: readonly Effect[];
}

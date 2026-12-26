// Generated from src/domain/rules/profile/feats.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from './basics.ts';

export type FeatCategory = 'origin' | 'general' | 'fighting-style' | 'epic-boon';

export interface FeatPrerequisite {
  readonly minLevel: number | null;
  /** Any one of them. */
  readonly abilityScore: {
    readonly abilities: readonly AbilityId[];
    readonly minimum: number;
  } | null;
  /** By id. */
  readonly featureId: string | null;
}

/** The sets of values allowed, spread over the named abilities. */
export interface FeatAbilityIncrease {
  readonly abilityIds: readonly AbilityId[];
  /** From the highest: [2] or [1, 1]. */
  readonly shapes: readonly (readonly number[])[];
}

export type FeatChoiceSpec =
  | {
      readonly kind: 'spells';
      /** One list serves cantrips and spell. */
      readonly listClassIds: readonly string[];
      /** The spellcasting ability is picked among these. */
      readonly abilityIds: readonly AbilityId[];
      readonly cantrips: number;
      readonly spells: number;
      readonly spellLevel: number;
      /** Per level gained, by others of the same list. */
      readonly replacements: number;
    }
  | {
      readonly kind: 'proficiencies';
      /** Skills and tools together. */
      readonly count: number;
      readonly skills: boolean;
      /** Null when no tool may be picked. */
      readonly toolCategoryId: string | null;
    };

export interface Feat {
  readonly id: string;
  readonly name: string;
  readonly category: FeatCategory;
  readonly prerequisite: FeatPrerequisite | null;
  readonly repeatable: boolean;
  /** Null when it raises none. */
  readonly abilityIncrease: FeatAbilityIncrease | null;
  /** Null with nothing to pick. */
  readonly choices: FeatChoiceSpec | null;
  readonly description: string;
}

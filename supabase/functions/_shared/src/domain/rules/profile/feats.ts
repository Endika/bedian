// Generated from src/domain/rules/profile/feats.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from './basics.ts';

export type FeatCategory = 'origin' | 'general' | 'fighting-style' | 'epic-boon';

export interface FeatPrerequisite {
  readonly minLevel: number | null;
  /** At least one of these abilities must reach the minimum score. */
  readonly abilityScore: {
    readonly abilities: readonly AbilityId[];
    readonly minimum: number;
  } | null;
  /** Class feature that must be had, by id. */
  readonly featureId: string | null;
}

/** The ability increase a feat gives, as the sets of values it allows spread over the abilities it names. */
export interface FeatAbilityIncrease {
  readonly abilityIds: readonly AbilityId[];
  /** Each shape lists the increases from the highest, such as [2] or [1, 1] for one score +2 or two scores +1. */
  readonly shapes: readonly (readonly number[])[];
}

/** What a feat asks its taker to pick, as the data says it. */
export type FeatChoiceSpec =
  | {
      readonly kind: 'spells';
      /** The classes whose list the cantrips and the spell come from; one list serves all of them. */
      readonly listClassIds: readonly string[];
      /** The abilities the spells are cast with. */
      readonly abilityIds: readonly AbilityId[];
      readonly cantrips: number;
      readonly spells: number;
      readonly spellLevel: number;
      /** How many of its spells may be replaced by others of the same list at each level gained. */
      readonly replacements: number;
    }
  | {
      readonly kind: 'proficiencies';
      /** How many proficiencies in all, skills and tools together. */
      readonly count: number;
      readonly skills: boolean;
      /** The category of the tools that may be picked; null when no tool may. */
      readonly toolCategoryId: string | null;
    };

export interface Feat {
  readonly id: string;
  readonly name: string;
  readonly category: FeatCategory;
  readonly prerequisite: FeatPrerequisite | null;
  readonly repeatable: boolean;
  /** Null for a feat that raises no ability score. */
  readonly abilityIncrease: FeatAbilityIncrease | null;
  /** Null for a feat with nothing to pick. */
  readonly choices: FeatChoiceSpec | null;
  readonly description: string;
}

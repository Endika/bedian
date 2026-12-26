// Generated from src/domain/rules/profile/classes.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId, Trait } from './basics.ts';
import type { ArmorCategory, EquipmentPackage, ItemReference, WeaponCategory } from './equipment.ts';
import type { FeatCategory } from './feats.ts';

/** `proficient` is skills the character already has. */
export interface SkillPool {
  readonly source: 'class-skills' | 'any' | 'proficient';
  /** Null leaves the source as it is. */
  readonly skillIds: readonly string[] | null;
}

/** Proficiencies an option gives when picked. */
export interface OptionGrants {
  readonly weaponCategories: readonly WeaponCategory[];
  readonly armorCategories: readonly ArmorCategory[];
}

export interface OptionPrerequisite {
  readonly level?: number;
  /** Of the same choice; must be picked first. */
  readonly optionId?: string;
}

export interface FeatureOption extends Trait {
  readonly grants?: OptionGrants;
  readonly prerequisite?: OptionPrerequisite;
}

/** Ids are unique within their feature. */
export type FeatureChoice =
  | {
      readonly kind: 'skill';
      readonly id: string;
      readonly count: number;
      readonly pool: SkillPool;
    }
  | { readonly kind: 'language'; readonly id: string; readonly count: number }
  | {
      readonly kind: 'feat';
      readonly id: string;
      readonly category: FeatCategory;
      /** Taken instead of a feat of the category, such as Druidic Warrior. */
      readonly alternatives: readonly Trait[];
      /** A feat of another category is allowed too, if its prerequisites are met. */
      readonly anyFeat: boolean;
    }
  | {
      readonly kind: 'options';
      readonly id: string;
      readonly count: number;
      /** Class progression with the total picks by level, when it grows. */
      readonly countProgressionId: string | null;
      readonly options: readonly FeatureOption[];
    };

export interface ClassFeature {
  readonly id: string;
  readonly name: string;
  /** First class level that gives it. */
  readonly level: number;
  /** Every class level that gives it; recurring ones, such as Expertise, list each. */
  readonly levels: readonly number[];
  readonly description: string;
  /** Learnt outright, such as Thieves' Cant; picked ones are in `choices`. */
  readonly languageIds: readonly string[];
  readonly choices: readonly FeatureChoice[];
}

/** From a class level on. */
export interface AlwaysPreparedSpells {
  readonly level: number;
  /** The subclass feature option they belong to, such as a terrain. */
  readonly optionId?: string;
  readonly spellIds: readonly string[];
}

/** The interface picks by the character's gender. */
export interface GenderedName {
  readonly masculine: string;
  readonly feminine: string;
  readonly neutral: string;
}

export interface Subclass {
  readonly id: string;
  readonly name: GenderedName;
  readonly features: readonly ClassFeature[];
  readonly alwaysPreparedSpells: readonly AlwaysPreparedSpells[];
}

export interface Spellcasting {
  readonly ability: AbilityId;
  /** By class level - 1. */
  readonly cantripsKnown: readonly number[];
  /** By class level - 1. */
  readonly spellsPrepared: readonly number[];
  /** By [class level - 1][spell level - 1]; nine entries per level. */
  readonly spellSlots: readonly (readonly number[])[];
  /** Back after a short rest too (Pact Magic). */
  readonly recoversOnShortRest: boolean;
}

export interface SkillChoices {
  readonly count: number;
  readonly options: readonly string[];
}

export type HitDie = 6 | 8 | 10 | 12;

export interface WeaponProficiencies {
  readonly categories: readonly WeaponCategory[];
  readonly weaponIds: readonly string[];
}

export interface ToolChoice {
  readonly count: number;
  readonly from: readonly ItemReference[];
}

export interface ToolProficiencies {
  readonly granted: readonly ItemReference[];
  readonly choices: readonly ToolChoice[];
}

/** `die` is die faces, `d6` a number of d6, `bonus` flat, `metres` a distance. */
export type ProgressionUnit = 'count' | 'die' | 'd6' | 'bonus' | 'metres';

/** By class level - 1. */
export interface ProgressionColumn {
  readonly id: string;
  readonly name: string;
  readonly unit: ProgressionUnit;
  readonly values: readonly number[];
}

export interface CharacterClass {
  readonly id: string;
  readonly name: GenderedName;
  readonly hitDie: HitDie;
  readonly primaryAbilities: readonly AbilityId[];
  /** All primary abilities (monk) or any one (fighter). */
  readonly primaryAbilityMode: 'all' | 'any';
  readonly savingThrows: readonly [AbilityId, AbilityId];
  readonly skillChoices: SkillChoices;
  readonly armorProficiencies: readonly ArmorCategory[];
  readonly weaponProficiencies: WeaponProficiencies;
  readonly toolProficiencies: ToolProficiencies;
  readonly startingEquipment: readonly EquipmentPackage[];
  readonly spellcasting: Spellcasting | null;
  /** Weapons whose mastery can be used, by class level - 1. */
  readonly weaponMasteryByLevel: readonly number[];
  readonly subclassLevel: number;
  readonly abilityScoreImprovementLevels: readonly number[];
  readonly progression: readonly ProgressionColumn[];
  readonly features: readonly ClassFeature[];
  readonly subclasses: readonly Subclass[];
}

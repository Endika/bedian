// Generated from src/domain/rules/profile/classes.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId, Trait } from './basics.ts';
import type { ArmorCategory, EquipmentPackage, ItemReference, WeaponCategory } from './equipment.ts';
import type { FeatCategory } from './feats.ts';

/** Where a skill choice draws from: the class list, any skill, or skills the character already has. */
export interface SkillPool {
  readonly source: 'class-skills' | 'any' | 'proficient';
  /** Narrows the pool to these skills; null leaves it as the source says. */
  readonly skillIds: readonly string[] | null;
}

/** Proficiencies an option gives when it is picked. */
export interface OptionGrants {
  readonly weaponCategories: readonly WeaponCategory[];
  readonly armorCategories: readonly ArmorCategory[];
}

/** What a character needs before it can pick an option. */
export interface OptionPrerequisite {
  readonly level?: number;
  /** Another option of the same choice that must be picked first. */
  readonly optionId?: string;
}

/** An option of a feature choice, such as a Metamagic option or an Eldritch Invocation. */
export interface FeatureOption extends Trait {
  readonly grants?: OptionGrants;
  readonly prerequisite?: OptionPrerequisite;
}

/** A pick a character makes when it gains a feature. Ids are unique within their feature. */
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
      /** What may be taken instead of a feat of the category, such as Druidic Warrior. */
      readonly alternatives: readonly Trait[];
      /** Whether a feat of another category is allowed too, as long as the prerequisites are met. */
      readonly anyFeat: boolean;
    }
  | {
      readonly kind: 'options';
      readonly id: string;
      /** Picks made when the feature is gained. */
      readonly count: number;
      /** Class progression holding the total picks by level, when it grows with the class. */
      readonly countProgressionId: string | null;
      readonly options: readonly FeatureOption[];
    };

/** A class or subclass feature, with its Spanish text. */
export interface ClassFeature {
  readonly id: string;
  readonly name: string;
  /** The first class level that gives the feature. */
  readonly level: number;
  /** Every class level that gives it; features that recur, such as Expertise, list each one. */
  readonly levels: readonly number[];
  readonly description: string;
  /** The languages it teaches on its own, such as Thieves' Cant; the ones it lets the person pick are in `choices`. */
  readonly languageIds: readonly string[];
  readonly choices: readonly FeatureChoice[];
}

/** Spells a subclass always has prepared from a class level on. */
export interface AlwaysPreparedSpells {
  readonly level: number;
  /** The option of a subclass feature choice these spells belong to, such as a terrain. */
  readonly optionId?: string;
  readonly spellIds: readonly string[];
}

/** A name in the three grammatical forms the interface picks from, by the gender of the character. */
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
  /** Indexed by class level - 1. */
  readonly cantripsKnown: readonly number[];
  /** Indexed by class level - 1. */
  readonly spellsPrepared: readonly number[];
  /** Indexed by [class level - 1][spell level - 1]; nine entries per level. */
  readonly spellSlots: readonly (readonly number[])[];
  /** Slots come back after a short rest too (Pact Magic). */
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

/**
 * What a table value counts: `count` of uses or points, `die` the faces of a die, `d6` a number
 * of d6, `bonus` a flat bonus and `metres` a distance.
 */
export type ProgressionUnit = 'count' | 'die' | 'd6' | 'bonus' | 'metres';

/** A column of the class features table, indexed by class level - 1. */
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
  /** Whether the class needs all its primary abilities (monk) or any one of them (fighter). */
  readonly primaryAbilityMode: 'all' | 'any';
  readonly savingThrows: readonly [AbilityId, AbilityId];
  readonly skillChoices: SkillChoices;
  readonly armorProficiencies: readonly ArmorCategory[];
  readonly weaponProficiencies: WeaponProficiencies;
  readonly toolProficiencies: ToolProficiencies;
  readonly startingEquipment: readonly EquipmentPackage[];
  readonly spellcasting: Spellcasting | null;
  /** Weapons whose mastery property can be used, indexed by class level - 1. */
  readonly weaponMasteryByLevel: readonly number[];
  readonly subclassLevel: number;
  readonly abilityScoreImprovementLevels: readonly number[];
  /** Resource and damage columns of the class table, such as Rage or Sneak Attack. */
  readonly progression: readonly ProgressionColumn[];
  readonly features: readonly ClassFeature[];
  readonly subclasses: readonly Subclass[];
}

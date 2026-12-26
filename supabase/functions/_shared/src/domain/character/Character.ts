// Generated from src/domain/character/Character.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from '../rules/RuleProfile.ts';
import type { HomebrewItem } from './Homebrew.ts';

export const CHARACTER_SCHEMA_VERSION = 1;

/** Only for the grammar of texts about the character; mechanics never read it. */
export type GrammaticalGender = 'feminine' | 'masculine' | 'neutral';

export type AbilityScores = Readonly<Record<AbilityId, number>>;

export type AbilityIncreases = Readonly<Partial<Record<AbilityId, number>>>;

/** In `Character.classes`, in the order taken. */
export interface ClassLevels {
  readonly classId: string;
  readonly subclassId: string | null;
  readonly level: number;
  /**
   * Rolls instead of the fixed value, before the Constitution modifier, one per level that gains
   * hit points: the first class from its level 2 (level 1 is always the maximum), others from their
   * level 1. Levels past the end take the fixed value.
   */
  readonly hitPointRolls: readonly number[];
}

/**
 * In SRD 5.2 an Ability Score Improvement is a feat, as are the +1 of a general feat or epic boon.
 * The rules cap scores (20, or 30 for a boon) but do not check the increases are legal: creation
 * and level up do.
 */
export interface FeatSelection {
  readonly featId: string;
  readonly source: FeatSource;
  readonly choices: FeatChoices | null;
  readonly abilityIncreases: AbilityIncreases;
}

/** The origin feats of background and species are in `originFeats`, not here. */
export interface FeatSource {
  readonly kind: 'class';
  readonly classId: string;
  readonly level: number;
}

/** What the feat's data made its taker pick (Magic Initiate, Skilled). */
export type FeatChoices =
  | {
      readonly kind: 'spells';
      readonly listClassId: string;
      readonly abilityId: AbilityId;
      readonly cantripIds: readonly string[];
      readonly spellIds: readonly string[];
    }
  | {
      readonly kind: 'proficiencies';
      readonly skillIds: readonly string[];
      readonly toolIds: readonly string[];
    };

/**
 * The rules derive which feats from background and species. Null for a feat with nothing to pick,
 * or a species with none.
 */
export interface OriginFeats {
  readonly background: FeatChoices | null;
  readonly species: FeatChoices | null;
}

/** A roll keeps the dice, so anyone can check the scores are the ones they give. */
export type AbilityScoreMethod =
  | { readonly kind: 'standard-array' }
  | { readonly kind: 'point-buy' }
  | { readonly kind: 'rolled'; readonly dice: readonly (readonly number[])[] };

export interface StartingEquipmentChoice {
  readonly classPackageId: string;
  readonly backgroundPackageId: string;
}

/**
 * Something of the story that is in no rule book, such as a key or a letter; the name tells one
 * from another.
 */
export interface Keepsake {
  readonly name: string;
  readonly quantity: number;
}

export interface PurchasedItem {
  readonly itemId: string;
  readonly quantity: number;
}

export interface CharacterCreation {
  readonly abilityScoreMethod: AbilityScoreMethod;
  readonly startingEquipment: StartingEquipmentChoice;
  /** The coins left are `Character.coins`. */
  readonly purchases: readonly PurchasedItem[];
}

/**
 * What background and species (`speciesChoices`) give is not repeated here: the rules derive it.
 */
export interface ChosenProficiencies {
  readonly skillIds: readonly string[];
  readonly expertiseSkillIds: readonly string[];
  readonly toolIds: readonly string[];
  /** Null for a background that gives a fixed tool. */
  readonly backgroundToolId: string | null;
  readonly languageIds: readonly string[];
  readonly weaponIds: readonly string[];
}

export interface EquipmentEntry {
  readonly itemId: string;
  readonly quantity: number;
  readonly equipped: boolean;
}

/** Each casting class has its own list, never shared. */
export interface ClassSpells {
  readonly cantripIds: readonly string[];
  /** Level 1 and higher; with a spellbook, a subset of it. */
  readonly preparedIds: readonly string[];
  /** Level 1 and higher; empty without a spellbook. */
  readonly spellbookIds: readonly string[];
}

export interface CharacterSpells {
  readonly byClass: Readonly<Record<string, ClassSpells>>;
  /** From another class's list, by the id of the option (e.g. Blessed Warrior). */
  readonly bonusCantripIds: Readonly<Record<string, readonly string[]>>;
}

export type SpentSlots = Readonly<Record<string, number>>;

export interface CharacterHitPoints {
  readonly current: number;
  readonly temporary: number;
}

/** Free text for the table and the narrator; no rule reads it. */
export interface Personality {
  readonly traits: string;
  readonly ideals: string;
  readonly bonds: string;
  readonly flaws: string;
  readonly relationships: string;
}

export interface Character {
  readonly schemaVersion: typeof CHARACTER_SCHEMA_VERSION;
  readonly id: string;
  readonly name: string;
  readonly grammaticalGender: GrammaticalGender;
  readonly speciesId: string;
  /**
   * By choice id (lineage option, Keen Senses or Skillful skill, Versatile feat). The rules derive
   * from them, so they are not repeated in `proficiencies` or `feats`.
   */
  readonly speciesChoices: Readonly<Record<string, string>>;
  /** For the species or lineage spells. */
  readonly speciesSpellcastingAbility: AbilityId | null;
  readonly backgroundId: string;
  /** Null for none. */
  readonly alignmentId: string | null;
  /** Each class once, the starting one first. */
  readonly classes: readonly ClassLevels[];
  readonly baseAbilityScores: AbilityScores;
  readonly backgroundAbilityIncreases: AbilityIncreases;
  /**
   * By feature id then choice id; a growing choice holds all its picks. For the fighting style of a
   * class that offers an alternative to a feat (Blessed Warrior, Druidic Warrior) it holds that
   * alternative.
   */
  readonly classFeatureChoices: Readonly<
    Record<string, Readonly<Record<string, readonly string[]>>>
  >;
  /** By class id. */
  readonly weaponMasteryIds: Readonly<Record<string, readonly string[]>>;
  /** Only those picked with levels. */
  readonly feats: readonly FeatSelection[];
  readonly originFeats: OriginFeats;
  readonly proficiencies: ChosenProficiencies;
  readonly equipment: readonly EquipmentEntry[];
  /** Left out when empty, so that an older reader still reads the sheet. */
  readonly homebrew?: readonly HomebrewItem[];
  /** Left out when empty, as `homebrew`. */
  readonly keepsakes?: readonly Keepsake[];
  /** By currency id. */
  readonly coins: Readonly<Record<string, number>>;
  readonly spells: CharacterSpells;
  /** By `slotKey`; left out when empty, as `homebrew`. */
  readonly spentSlots?: SpentSlots;
  readonly hitPoints: CharacterHitPoints;
  readonly xp: number;
  readonly personality: Personality | null;
  /** Free notes of the player; no rule reads them. */
  readonly notes: string;
  readonly creation: CharacterCreation;
}

// Generated from src/domain/character/Character.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from '../rules/RuleProfile.ts';
import type { HomebrewItem } from './Homebrew.ts';

export const CHARACTER_SCHEMA_VERSION = 1;

/** Only for the grammar of the texts about the character; mechanics never read it. */
export type GrammaticalGender = 'feminine' | 'masculine' | 'neutral';

export type AbilityScores = Readonly<Record<AbilityId, number>>;

/** Points added to some abilities; the abilities left out get nothing. */
export type AbilityIncreases = Readonly<Partial<Record<AbilityId, number>>>;

/** The levels a character has in one class. The array of classes is in the order they were taken. */
export interface ClassLevels {
  readonly classId: string;
  readonly subclassId: string | null;
  readonly level: number;
  /**
   * The hit points rolled instead of taking the fixed value, before the Constitution modifier.
   * Each entry is a level that gains hit points, in order: the first class from its level 2
   * (level 1 always has the maximum) and any other class from its level 1. Levels past the end of
   * the list take the fixed value of the profile.
   */
  readonly hitPointRolls: readonly number[];
}

/**
 * A feat the character picked with a level, with what it asked it to pick and the ability
 * increases it gave. In the SRD 5.2 an Ability Score Improvement is a feat (`ability-score-improvement`)
 * whose increases are these; so are the +1 of a general feat or an epic boon. The rules cap the
 * scores (20, or 30 for an epic boon) but do not check the increases are legal (+2 or +1 and +1 for
 * an Ability Score Improvement, only Strength or Dexterity for Grappler, +1 for a boon, nothing wasted
 * against the cap, the level reached): that is for creation and level up.
 */
export interface FeatSelection {
  readonly featId: string;
  readonly source: FeatSource;
  readonly choices: FeatChoices | null;
  readonly abilityIncreases: AbilityIncreases;
}

/** The class level that gave a feat. The origin feats of the background and the species are `originFeats`. */
export interface FeatSource {
  readonly kind: 'class';
  readonly classId: string;
  readonly level: number;
}

/**
 * What a feat had its taker pick, as the data for the feat says: the spells of a list and the
 * ability to cast them with (Magic Initiate), or skills and tools (Skilled). A feat with nothing
 * to pick has none.
 */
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
 * What was picked for the origin feat of the background and for the one the Versatile trait of
 * the species gives. Which feats they are the rules derive from the background and the species;
 * null is for a feat with nothing to pick, or for a species that gives none.
 */
export interface OriginFeats {
  readonly background: FeatChoices | null;
  readonly species: FeatChoices | null;
}

/**
 * How the six scores came about. A roll keeps the dice, so that anyone can check the scores of the
 * character are those the dice give.
 */
export type AbilityScoreMethod =
  | { readonly kind: 'standard-array' }
  | { readonly kind: 'point-buy' }
  | { readonly kind: 'rolled'; readonly dice: readonly (readonly number[])[] };

/** The alternative taken of the starting equipment of the class and of the background. */
export interface StartingEquipmentChoice {
  readonly classPackageId: string;
  readonly backgroundPackageId: string;
}

/** Something of the story that is in no book of rules, such as a key or a letter; the name tells one from another. */
export interface Keepsake {
  readonly name: string;
  readonly quantity: number;
}

/** An item bought with the coins of the starting equipment. */
export interface PurchasedItem {
  readonly itemId: string;
  readonly quantity: number;
}

/** How the character was made, kept so that its creation can be checked at any time. */
export interface CharacterCreation {
  readonly abilityScoreMethod: AbilityScoreMethod;
  readonly startingEquipment: StartingEquipmentChoice;
  /** What the coins of the alternatives bought; the coins left are `Character.coins`. */
  readonly purchases: readonly PurchasedItem[];
}

/**
 * What the character picked for its classes: the skills of the class lists, the expertise, the tools,
 * languages and weapons. What the background gives and what the species asked for (`speciesChoices`)
 * are not repeated here, as the rules derive them.
 */
export interface ChosenProficiencies {
  readonly skillIds: readonly string[];
  /** Skills whose proficiency bonus is doubled. */
  readonly expertiseSkillIds: readonly string[];
  /** The tools the class lets it pick. */
  readonly toolIds: readonly string[];
  /** The tool of a category that the background gives instead of a given one; null for a background that gives a given tool. */
  readonly backgroundToolId: string | null;
  readonly languageIds: readonly string[];
  readonly weaponIds: readonly string[];
}

export interface EquipmentEntry {
  readonly itemId: string;
  readonly quantity: number;
  readonly equipped: boolean;
}

/** The spells of one casting class, each of its own list: the lists are never shared between classes. */
export interface ClassSpells {
  readonly cantripIds: readonly string[];
  /** The spells of level 1 and higher prepared; for a class with a spellbook, a subset of it. */
  readonly preparedIds: readonly string[];
  /** The spells of level 1 and higher in the spellbook; empty for a class without one. */
  readonly spellbookIds: readonly string[];
}

export interface CharacterSpells {
  /** By class id. */
  readonly byClass: Readonly<Record<string, ClassSpells>>;
  /** Cantrips from the list of another class that an option gives, by the id of the option, such as Blessed Warrior. */
  readonly bonusCantripIds: Readonly<Record<string, readonly string[]>>;
}

export type SpentSlots = Readonly<Record<string, number>>;

export interface CharacterHitPoints {
  readonly current: number;
  readonly temporary: number;
}

/** Free text for the table and the narrator; no rule ever reads it. */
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
   * What the species asked for, by choice id: the option of a lineage, the skill of Keen Senses or
   * Skillful, the origin feat of Versatile. The rules derive the skill and the effects of the lineage
   * and the feat from these, so they are not repeated in `proficiencies` or `feats`.
   */
  readonly speciesChoices: Readonly<Record<string, string>>;
  /** The ability the spells of the species or its lineage use, when they have any. */
  readonly speciesSpellcastingAbility: AbilityId | null;
  readonly backgroundId: string;
  /** The alignment, one of the profile; null for a character with none. */
  readonly alignmentId: string | null;
  /** Each class once, the first being the class the character started with. */
  readonly classes: readonly ClassLevels[];
  readonly baseAbilityScores: AbilityScores;
  readonly backgroundAbilityIncreases: AbilityIncreases;
  /**
   * What the character picked among the options of class features, by feature id and then by
   * choice id: the Divine Order of the cleric, the Primal Order of the druid, the Metamagic of the
   * sorcerer. A choice that grows with the class holds all its picks. The rules derive the armor
   * training and the bonuses of the options from it. For the fighting style of a class that offers
   * an alternative instead of a feat (Blessed Warrior, Druidic Warrior) it holds that alternative.
   */
  readonly classFeatureChoices: Readonly<
    Record<string, Readonly<Record<string, readonly string[]>>>
  >;
  /** The weapons whose mastery property each class lets the character use, by class id. */
  readonly weaponMasteryIds: Readonly<Record<string, readonly string[]>>;
  /** The feats picked with the levels. */
  readonly feats: readonly FeatSelection[];
  readonly originFeats: OriginFeats;
  readonly proficiencies: ChosenProficiencies;
  readonly equipment: readonly EquipmentEntry[];
  /** The items made up for the character; left out when there are none, so that an older reader still reads the sheet. */
  readonly homebrew?: readonly HomebrewItem[];
  /** The things of the story the character carries; left out when there are none, for the same reason. */
  readonly keepsakes?: readonly Keepsake[];
  /** The coins the character has, by currency id. */
  readonly coins: Readonly<Record<string, number>>;
  readonly spells: CharacterSpells;
  /** The spell slots spent, by `slotKey`; left out when there are none, for the same reason. */
  readonly spentSlots?: SpentSlots;
  readonly hitPoints: CharacterHitPoints;
  readonly xp: number;
  readonly personality: Personality | null;
  /** Free notes of the player for the table and the narrator, like the personality; no rule ever reads them. */
  readonly notes: string;
  readonly creation: CharacterCreation;
}

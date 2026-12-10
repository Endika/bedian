import type { AbilityId } from '../rules/RuleProfile';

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
 * A feat the character picked, with the options it asked for by choice id and the ability
 * increases it gave. In the SRD 5.2 an Ability Score Improvement is a feat (`ability-score-improvement`)
 * whose increases are these; so are the +1 of a general feat or an epic boon. The rules cap the
 * scores (20, or 30 for an epic boon) but do not check the increases are legal (+2 or +1 and +1 for
 * an Ability Score Improvement, only Strength or Dexterity for Grappler, +1 for a boon, nothing wasted
 * against the cap, the level reached): that is for creation and level up.
 */
export interface FeatSelection {
  readonly featId: string;
  readonly source: FeatSource;
  readonly choices: Readonly<Record<string, readonly string[]>>;
  readonly abilityIncreases: AbilityIncreases;
}

/**
 * Where a feat came from: a class level that gave it, or the origin feat of the background or of
 * the species. The rules derive the origin feats themselves, so an entry with one of those sources
 * only carries what the player picked for that feat (its choices and ability increases).
 */
export type FeatSource =
  | { readonly kind: 'background' }
  | { readonly kind: 'species' }
  | { readonly kind: 'class'; readonly classId: string; readonly level: number };

/**
 * What the character picked for its classes: the skills of the class lists, the expertise, the tools,
 * languages and weapons. What the background gives and what the species asked for (`speciesChoices`)
 * are not repeated here, as the rules derive them.
 */
export interface ChosenProficiencies {
  readonly skillIds: readonly string[];
  /** Skills whose proficiency bonus is doubled. */
  readonly expertiseSkillIds: readonly string[];
  readonly toolIds: readonly string[];
  readonly languageIds: readonly string[];
  readonly weaponIds: readonly string[];
}

export interface EquipmentEntry {
  readonly itemId: string;
  readonly quantity: number;
  readonly equipped: boolean;
}

export interface CharacterSpells {
  readonly knownSpellIds: readonly string[];
  readonly preparedSpellIds: readonly string[];
}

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
  /** Each class once, the first being the class the character started with. */
  readonly classes: readonly ClassLevels[];
  readonly baseAbilityScores: AbilityScores;
  readonly backgroundAbilityIncreases: AbilityIncreases;
  /**
   * What the character picked among the options of class features, by feature id and then by
   * choice id: the Divine Order of the cleric, the Primal Order of the druid. The rules derive the
   * armor training and the bonuses of the option from it.
   */
  readonly classFeatureChoices: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** The feats picked with the levels, not the origin feat of the background or of the species, which the rules derive. */
  readonly feats: readonly FeatSelection[];
  readonly proficiencies: ChosenProficiencies;
  readonly equipment: readonly EquipmentEntry[];
  readonly spells: CharacterSpells;
  readonly hitPoints: CharacterHitPoints;
  readonly xp: number;
  readonly personality: Personality | null;
}

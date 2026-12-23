// Generated from src/domain/rules/profile/creation.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from './basics.ts';
import type { ArmorCategory, WeaponCategory } from './equipment.ts';

/** The way to roll the six scores: the dice thrown, and how many of the highest are added up. */
export interface RandomScoreMethod {
  readonly rolls: number;
  readonly dice: number;
  readonly sides: number;
  readonly keepHighest: number;
  readonly description: string;
}

export interface PointBuyCost {
  readonly score: number;
  readonly cost: number;
}

export interface ClassScoreArray {
  readonly classId: string;
  readonly scores: Readonly<Record<AbilityId, number>>;
}

export interface AbilityScoreGeneration {
  readonly standardArray: readonly number[];
  readonly random: RandomScoreMethod;
  readonly pointBuy: {
    readonly budget: number;
    readonly costs: readonly PointBuyCost[];
  };
  /** How to assign the standard array to each class. */
  readonly standardArrayByClass: readonly ClassScoreArray[];
}

export interface LanguageRoll {
  readonly minRoll: number;
  readonly maxRoll: number;
  readonly languageId: string;
}

export interface LanguageTables {
  readonly standard: {
    readonly sides: number;
    /** The language every player character knows, which is not rolled. */
    readonly knownByAllId: string;
    /** The standard languages a character picks besides the one everyone knows. */
    readonly chosenCount: number;
    readonly rows: readonly LanguageRoll[];
  };
}

export interface LevelAdvancementStep {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

export interface LevelAdvancement {
  /** The hit points a character has at level 1 before the Constitution modifier, by class id. */
  readonly levelOneHitPoints: Readonly<Record<string, number>>;
  /** The fixed hit points gained per level above the first before the Constitution modifier, by class id. */
  readonly fixedHitPoints: Readonly<Record<string, number>>;
  readonly steps: readonly LevelAdvancementStep[];
  /** The spells a class keeps in a spellbook, by class id: those it starts with and those it adds per level after the first. */
  readonly spellbooks: Readonly<Record<string, SpellbookSize>>;
  /** What a character may replace when it gains a level in each class, by class id. */
  readonly replacements: Readonly<Record<string, ReplacementRule>>;
  /** The classes whose weapon masteries are for melee weapons only. */
  readonly meleeMasteryClassIds: readonly string[];
}

/**
 * How many of what a character has it may replace when it gains a level in the class; null leaves
 * it free, as it is for what the class changes when it rests.
 */
export interface ReplacementRule {
  readonly cantrips: number | null;
  readonly prepared: number | null;
  /** The cantrips an option gives from the list of another class, for each option. */
  readonly bonusCantrips: number | null;
  /** The fighting style feats it may replace by another one. */
  readonly fightingStyles: number;
  /** The options picked in a feature, by feature id; a feature not here is free. */
  readonly choices: Readonly<Record<string, number>>;
}

export interface SpellbookSize {
  readonly initial: number;
  readonly perLevel: number;
}

export interface RarityCount {
  readonly rarityId: string;
  readonly count: number;
}

export interface StartingGold {
  readonly currencyId: string;
  readonly base: number;
  readonly dice: { readonly count: number; readonly sides: number; readonly multiplier: number };
}

/** What a character starting at a level in the band has besides the standard equipment. */
export interface StartingBand {
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly gold: StartingGold | null;
  readonly magicItems: readonly RarityCount[];
}

export interface MulticlassPrerequisite {
  /** Whether the character needs the minimum score in all the abilities or in any one of them. */
  readonly match: 'all' | 'any';
  readonly abilityIds: readonly AbilityId[];
}

export interface MulticlassProficiencies {
  readonly weaponCategories: readonly WeaponCategory[];
  readonly armorCategories: readonly ArmorCategory[];
  /** The skills to choose: from every skill or from the skills of the class. */
  readonly skills: { readonly count: number; readonly pool: 'any' | 'class' } | null;
  readonly toolIds: readonly string[];
  readonly toolChoices: { readonly count: number; readonly categoryId: string } | null;
}

export interface MulticlassClass {
  readonly classId: string;
  readonly prerequisite: MulticlassPrerequisite;
  /** How the levels of the class count towards the spellcaster level; half the levels round up. */
  readonly casterShare: 'full' | 'half' | null;
  readonly proficiencies: MulticlassProficiencies;
}

export interface Multiclassing {
  /** The score a character needs in the primary abilities of the new class and the current ones. */
  readonly minimumScore: number;
  readonly classes: readonly MulticlassClass[];
  /** Spell slots by spellcaster level - 1 and then by spell level - 1; 0 where there are none. */
  readonly casterSpellSlots: readonly (readonly number[])[];
}

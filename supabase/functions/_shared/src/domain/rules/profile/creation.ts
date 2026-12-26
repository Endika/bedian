// Generated from src/domain/rules/profile/creation.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from './basics.ts';
import type { ArmorCategory, WeaponCategory } from './equipment.ts';

/** `keepHighest` dice of each roll are added. */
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
    /** Not rolled. */
    readonly knownByAllId: string;
    /** Besides the one everyone knows. */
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
  /** Before the Constitution modifier, by class id. */
  readonly levelOneHitPoints: Readonly<Record<string, number>>;
  /** Per level above the first, before the Constitution modifier, by class id. */
  readonly fixedHitPoints: Readonly<Record<string, number>>;
  readonly steps: readonly LevelAdvancementStep[];
  /** By class id. */
  readonly spellbooks: Readonly<Record<string, SpellbookSize>>;
  /** By class id. */
  readonly replacements: Readonly<Record<string, ReplacementRule>>;
  /** Classes whose weapon masteries are for melee weapons only. */
  readonly meleeMasteryClassIds: readonly string[];
}

/** Per level gained in the class; null is free, as for what the class changes when it rests. */
export interface ReplacementRule {
  readonly cantrips: number | null;
  readonly prepared: number | null;
  /** From another class's list, per option. */
  readonly bonusCantrips: number | null;
  /** Fighting style feats it may replace. */
  readonly fightingStyles: number;
  /** By feature id; one not listed is free. */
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

export interface StartingBand {
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly gold: StartingGold | null;
  readonly magicItems: readonly RarityCount[];
}

export interface MulticlassPrerequisite {
  /** The minimum in all the abilities or in any one. */
  readonly match: 'all' | 'any';
  readonly abilityIds: readonly AbilityId[];
}

export interface MulticlassProficiencies {
  readonly weaponCategories: readonly WeaponCategory[];
  readonly armorCategories: readonly ArmorCategory[];
  /** From every skill or from the class's. */
  readonly skills: { readonly count: number; readonly pool: 'any' | 'class' } | null;
  readonly toolIds: readonly string[];
  readonly toolChoices: { readonly count: number; readonly categoryId: string } | null;
}

export interface MulticlassClass {
  readonly classId: string;
  readonly prerequisite: MulticlassPrerequisite;
  /** Half levels round up. */
  readonly casterShare: 'full' | 'half' | null;
  readonly proficiencies: MulticlassProficiencies;
}

export interface Multiclassing {
  /** In the primary abilities of the new class and the current ones. */
  readonly minimumScore: number;
  readonly classes: readonly MulticlassClass[];
  /** By [spellcaster level - 1][spell level - 1]. */
  readonly casterSpellSlots: readonly (readonly number[])[];
}

// Generated from src/domain/character/Advancement.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId, FeatureChoice } from '../rules/RuleProfile.ts';
import type { Character, FeatChoices, FeatSelection, OriginFeats } from './Character.ts';
import type { ValidationIssue } from './ValidationIssue.ts';

/** `value` is the player's roll, 1 to the hit die. */
export type HitPointChoice =
  { readonly kind: 'fixed' } | { readonly kind: 'roll'; readonly value: number };

/**
 * `count` is the picks asked now, except for options, where it is all those held after the level: a
 * growing choice (the sorcerer's Metamagic) is picked again in full.
 */
export interface FeatureChoiceRequest {
  readonly featureId: string;
  readonly choice: FeatureChoice;
  readonly count: number;
  readonly eligibleFeatIds: readonly string[];
}

export interface SubclassOption {
  readonly subclassId: string;
  readonly featureChoices: readonly FeatureChoiceRequest[];
}

export interface ClassSpellLimits {
  readonly classId: string;
  /** Includes those that options give from the list of the class. */
  readonly cantrips: number;
  readonly prepared: number;
  /** 0 when the slots allow none. */
  readonly maxSpellLevel: number;
  /** Spells of level 1 and higher; null for a class without a spellbook. */
  readonly spellbook: number | null;
}

export interface BonusCantripLimit {
  readonly sourceId: string;
  readonly listClassId: string;
  readonly count: number;
}

export interface SpellLimits {
  readonly classes: readonly ClassSpellLimits[];
  readonly bonusCantrips: readonly BonusCantripLimit[];
}

export interface MulticlassGrant {
  /** From those the character is not proficient in; `count` is 0 when the class gives none. */
  readonly skills: { readonly count: number; readonly skillIds: readonly string[] };
  readonly tools: { readonly count: number; readonly toolIds: readonly string[] };
}

export interface WeaponMasteryOffer {
  readonly count: number;
  readonly weaponIds: readonly string[];
}

export interface ClassAdvancementOption {
  readonly classId: string;
  readonly isNew: boolean;
  readonly newLevel: number;
  readonly hitDie: number;
  readonly fixedHitPoints: number;
  readonly subclasses: readonly SubclassOption[];
  readonly featureChoices: readonly FeatureChoiceRequest[];
  readonly spells: SpellLimits;
  /** After the level; the picks are kept while the count does not change. */
  readonly weaponMasteries: WeaponMasteryOffer;
  readonly multiclass: MulticlassGrant | null;
}

/** What a class asks of whoever takes it, or another beside it. */
export interface UnmetPrerequisite {
  readonly classId: string;
  readonly match: 'all' | 'any';
  readonly minimum: number;
  /** Only those that fall short. */
  readonly scores: readonly { readonly abilityId: AbilityId; readonly score: number }[];
}

export interface BarredClass {
  readonly classId: string;
  readonly unmet: readonly UnmetPrerequisite[];
}

export type LevelUpBlocker = 'max-level' | 'not-enough-xp';

export interface LevelUpOptions {
  readonly totalLevel: number;
  /** Total XP; null at the maximum level. */
  readonly xpRequired: number | null;
  readonly blocked: LevelUpBlocker | null;
  readonly classes: readonly ClassAdvancementOption[];
  /** New ones out of reach. */
  readonly barred: readonly BarredClass[];
}

export type FeatDetails = Pick<FeatSelection, 'choices' | 'abilityIncreases'>;

export interface FightingStyleSwap {
  readonly from: string;
  readonly to: string;
}

export interface LevelUpChoice {
  readonly classId: string;
  readonly hitPoints: HitPointChoice;
  readonly subclassId: string | null;
  /**
   * By feature id and then choice id: skill, language or option ids, and for a choice of feat the
   * id of the feat or of the alternative.
   */
  readonly picks: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  readonly featDetails: Readonly<Record<string, FeatDetails>>;
  readonly multiclass: {
    readonly skillIds: readonly string[];
    readonly toolIds: readonly string[];
  };
  /** After the level, replacing the current ones; null keeps them. */
  readonly weaponMasteries: readonly string[] | null;
  readonly spells: Character['spells'];
  /** After the level, to replace a spell of Magic Initiate; null keeps it. */
  readonly originFeats: OriginFeats | null;
  /** The same for level feats, in the order of `Character.feats`; null keeps it. */
  readonly featChoices: readonly (FeatChoices | null)[] | null;
  readonly fightingStyleSwaps: readonly FightingStyleSwap[];
}

export type LevelUpResult =
  | {
      readonly ok: true;
      readonly character: Character;
      /** Suggestions that do not stop the level, such as a skill already proficient. */
      readonly warnings: readonly ValidationIssue[];
    }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

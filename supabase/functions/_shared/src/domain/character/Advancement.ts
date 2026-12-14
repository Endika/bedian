// Generated from src/domain/character/Advancement.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { FeatureChoice } from '../rules/RuleProfile.ts';
import type { Character, FeatChoices, FeatSelection, OriginFeats } from './Character.ts';
import type { ValidationIssue } from './ValidationIssue.ts';

/** What a level gives in hit points: the fixed value of the class, or the roll the player made (1 to the hit die). */
export type HitPointChoice =
  | { readonly kind: 'fixed' }
  | { readonly kind: 'roll'; readonly value: number };

/**
 * A pick a class feature asks for when it is gained. `count` is how many picks it asks for now:
 * new skills, languages or feats, but for options all those the character holds after the level
 * (a choice that grows, such as the Metamagic of the sorcerer, is picked again in full).
 */
export interface FeatureChoiceRequest {
  readonly featureId: string;
  readonly choice: FeatureChoice;
  readonly count: number;
  /** For a choice of feat, the feats the character can take now; empty otherwise. */
  readonly eligibleFeatIds: readonly string[];
}

/** A subclass the character can take, with the picks its features ask for at the level. */
export interface SubclassOption {
  readonly subclassId: string;
  readonly featureChoices: readonly FeatureChoiceRequest[];
}

/** What one casting class lets the character have, by its own table. */
export interface ClassSpellLimits {
  readonly classId: string;
  /** Cantrips known, with those that options give from the list of the class. */
  readonly cantrips: number;
  readonly prepared: number;
  /** The highest level of spell the slots of the class allow; 0 when they allow none. */
  readonly maxSpellLevel: number;
  /** The spells of level 1 and higher the spellbook holds; null for a class without a spellbook. */
  readonly spellbook: number | null;
}

/** Cantrips of the list of another class that an option gives. */
export interface BonusCantripLimit {
  readonly sourceId: string;
  readonly listClassId: string;
  readonly count: number;
}

/** What the casting classes of the character let it have after the level, class by class. */
export interface SpellLimits {
  readonly classes: readonly ClassSpellLimits[];
  readonly bonusCantrips: readonly BonusCantripLimit[];
}

/** What joining a class gives besides its level 1 features. */
export interface MulticlassGrant {
  /** The skills to pick, from those the character is not proficient in; count 0 when the class gives none. */
  readonly skills: { readonly count: number; readonly skillIds: readonly string[] };
  readonly tools: { readonly count: number; readonly toolIds: readonly string[] };
}

/** The weapons whose mastery a class lets the character use at a level, and from which. */
export interface WeaponMasteryOffer {
  readonly count: number;
  readonly weaponIds: readonly string[];
}

/** One class the character can take its next level in. */
export interface ClassAdvancementOption {
  readonly classId: string;
  /** Whether the character does not have the class yet. */
  readonly isNew: boolean;
  /** The level in the class after this one. */
  readonly newLevel: number;
  readonly hitDie: number;
  readonly fixedHitPoints: number;
  /** The subclasses to pick from when this level gives one; empty otherwise. */
  readonly subclasses: readonly SubclassOption[];
  /** The picks asked by the class features of the level and by the subclass already taken. */
  readonly featureChoices: readonly FeatureChoiceRequest[];
  readonly spells: SpellLimits;
  /** What the class lets the character use after the level; the picks are kept while the count does not change. */
  readonly weaponMasteries: WeaponMasteryOffer;
  /** Only for a class the character joins. */
  readonly multiclass: MulticlassGrant | null;
}

export type LevelUpBlocker = 'max-level' | 'not-enough-xp';

export interface LevelUpOptions {
  readonly totalLevel: number;
  /** The total XP the next level needs; null at the maximum level. */
  readonly xpRequired: number | null;
  readonly blocked: LevelUpBlocker | null;
  /** Empty when `blocked`. */
  readonly classes: readonly ClassAdvancementOption[];
}

/** What the player picked for a feat taken with the level, besides which feat it is. */
export type FeatDetails = Pick<FeatSelection, 'choices' | 'abilityIncreases'>;

/** A fighting style feat of a class replaced by another feat of the category. */
export interface FightingStyleSwap {
  readonly from: string;
  readonly to: string;
}

export interface LevelUpChoice {
  readonly classId: string;
  readonly hitPoints: HitPointChoice;
  readonly subclassId: string | null;
  /**
   * The picks for each request of the option, by feature id and then choice id: skill ids,
   * language ids, option ids, and for a choice of feat the id of the feat or of the alternative.
   */
  readonly picks: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  /** The details of the feats picked, by feat id. */
  readonly featDetails: Readonly<Record<string, FeatDetails>>;
  /** The skills and tools a class joined for the first time gives. */
  readonly multiclass: {
    readonly skillIds: readonly string[];
    readonly toolIds: readonly string[];
  };
  /** The weapons of the class the character masters after the level, which replace its current ones; null keeps them. */
  readonly weaponMasteries: readonly string[] | null;
  /** The spells the character has after the level, which replace its current ones. */
  readonly spells: Character['spells'];
  /** What was picked for the origin feats after the level, to replace a spell of Magic Initiate; null keeps it. */
  readonly originFeats: OriginFeats | null;
  /** The same for the feats taken with levels, in the order of `Character.feats`; null keeps it. */
  readonly featChoices: readonly (FeatChoices | null)[] | null;
  /** The fighting style feats the level replaces, each by a different one. */
  readonly fightingStyleSwaps: readonly FightingStyleSwap[];
}

export type LevelUpResult =
  | {
      readonly ok: true;
      readonly character: Character;
      /** Suggestions that do not stop the level, such as a skill the character was proficient in already. */
      readonly warnings: readonly ValidationIssue[];
    }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

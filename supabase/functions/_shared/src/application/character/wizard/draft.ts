// Generated from src/application/character/wizard/draft.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GrammaticalGender } from '../../../domain/character/Character.ts';
import type { AbilityId } from '../../../domain/rules/RuleProfile.ts';

export const DRAFT_VERSION = 1;

export const ABILITY_IDS: readonly AbilityId[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export const STEP_IDS = [
  'class',
  'origin',
  'abilities',
  'proficiencies',
  'equipment',
  'spells',
  'identity',
] as const;

export type StepId = (typeof STEP_IDS)[number];

export type AbilityMethod = 'standard-array' | 'point-buy' | 'rolled';

export type ByAbility<T> = Readonly<Record<AbilityId, T>>;

/** How the background raises the scores: +2 and +1, or +1 on the three it offers. */
export type IncreaseMode = 'two-one' | 'one-one-one';

/** What was picked for an origin feat: the spell list and ability of Magic Initiate, or the skills of Skilled. */
export interface FeatDraft {
  readonly listClassId: string | null;
  readonly abilityId: AbilityId | null;
  readonly cantripIds: readonly string[];
  readonly spellIds: readonly string[];
  readonly skillIds: readonly string[];
  readonly toolIds: readonly string[];
}

export interface SpellDraft {
  readonly cantripIds: readonly string[];
  readonly preparedIds: readonly string[];
  readonly spellbookIds: readonly string[];
}

export interface PersonalityDraft {
  readonly traits: string;
  readonly ideals: string;
  readonly bonds: string;
  readonly flaws: string;
  readonly relationships: string;
}

export interface PurchaseDraft {
  readonly itemId: string;
  readonly quantity: number;
}

/**
 * What the person has picked so far, as plain data that survives a reload. Nothing here is derived:
 * the character, its numbers and its problems are worked out from the draft and the profile.
 */
export interface WizardDraft {
  /** Where the dice of a rolled method come from, so that a reload shows the same dice. */
  readonly seed: number;
  readonly characterId: string;
  readonly classId: string | null;
  readonly backgroundId: string | null;
  readonly speciesId: string | null;
  readonly speciesChoices: Readonly<Record<string, string>>;
  readonly speciesAbility: AbilityId | null;
  readonly alignmentId: string | null;
  readonly languageIds: readonly string[];
  readonly method: AbilityMethod;
  /** For the array and the rolled scores: the index of the score each ability takes. */
  readonly slots: ByAbility<number | null>;
  readonly pointBuy: ByAbility<number>;
  readonly increaseMode: IncreaseMode;
  readonly increasePlusTwo: AbilityId | null;
  readonly increasePlusOne: AbilityId | null;
  readonly skillIds: readonly string[];
  readonly expertiseSkillIds: readonly string[];
  readonly toolIds: readonly string[];
  readonly backgroundToolId: string | null;
  readonly featureChoices: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  readonly masteryIds: readonly string[];
  readonly backgroundFeat: FeatDraft;
  readonly speciesFeat: FeatDraft;
  readonly classPackageId: string | null;
  readonly backgroundPackageId: string | null;
  /** The item taken for each category of item a package gives, by category id. */
  readonly categoryItems: Readonly<Record<string, string>>;
  readonly purchases: readonly PurchaseDraft[];
  readonly spells: SpellDraft;
  readonly name: string;
  readonly gender: GrammaticalGender | null;
  readonly personality: PersonalityDraft;
}

/** The choice that, when changed, takes the picks that depended on it away. */
export type RootChoice = 'class' | 'background' | 'species';

export interface Cleared {
  readonly cause: RootChoice;
  /** The picks that went, in Spanish, so the person knows what to do again. */
  readonly fields: readonly string[];
}

export interface WizardState {
  readonly draft: WizardDraft;
  /** What the last change of class, background or species took away; null for anything else. */
  readonly cleared: Cleared | null;
  readonly step: StepId;
  /** The steps the person has been in, which are the ones the indicator can judge. */
  readonly visited: readonly StepId[];
}

export const LOWEST_POINT_BUY_SCORE = 8;

const noAbilities = <T>(value: T): ByAbility<T> => ({
  str: value,
  dex: value,
  con: value,
  int: value,
  wis: value,
  cha: value,
});

export const emptyFeatDraft: FeatDraft = {
  listClassId: null,
  abilityId: null,
  cantripIds: [],
  spellIds: [],
  skillIds: [],
  toolIds: [],
};

export function emptyDraft(seed: number, characterId: string): WizardDraft {
  return {
    seed,
    characterId,
    classId: null,
    backgroundId: null,
    speciesId: null,
    speciesChoices: {},
    speciesAbility: null,
    alignmentId: null,
    languageIds: [],
    method: 'standard-array',
    slots: noAbilities(null),
    pointBuy: noAbilities(LOWEST_POINT_BUY_SCORE),
    increaseMode: 'two-one',
    increasePlusTwo: null,
    increasePlusOne: null,
    skillIds: [],
    expertiseSkillIds: [],
    toolIds: [],
    backgroundToolId: null,
    featureChoices: {},
    masteryIds: [],
    backgroundFeat: emptyFeatDraft,
    speciesFeat: emptyFeatDraft,
    classPackageId: null,
    backgroundPackageId: null,
    categoryItems: {},
    purchases: [],
    spells: { cantripIds: [], preparedIds: [], spellbookIds: [] },
    name: '',
    gender: null,
    personality: { traits: '', ideals: '', bonds: '', flaws: '', relationships: '' },
  };
}

export function initialState(seed: number, characterId: string): WizardState {
  return { draft: emptyDraft(seed, characterId), cleared: null, step: 'class', visited: ['class'] };
}

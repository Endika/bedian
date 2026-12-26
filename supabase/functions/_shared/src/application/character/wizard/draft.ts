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

/** +2 and +1, or +1 to each of the three the background offers. */
export type IncreaseMode = 'two-one' | 'one-one-one';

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

/** Only picks, as plain data that survives a reload; nothing derived. */
export interface WizardDraft {
  /** So a reload shows the same dice. */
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
  readonly categoryItems: Readonly<Record<string, string>>;
  readonly purchases: readonly PurchaseDraft[];
  readonly spells: SpellDraft;
  readonly name: string;
  readonly gender: GrammaticalGender | null;
  readonly personality: PersonalityDraft;
}

/** Changing it drops the picks that depended on it. */
export type RootChoice = 'class' | 'background' | 'species';

export interface Cleared {
  readonly cause: RootChoice;
  readonly fields: readonly string[];
}

export interface WizardState {
  readonly draft: WizardDraft;
  /** Null unless the last change was of class, background or species. */
  readonly cleared: Cleared | null;
  readonly step: StepId;
  /** Only these can be judged by the indicator. */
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

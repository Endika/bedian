// Generated from src/application/character/wizard/draftStorage.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  dictionary,
  integer,
  list,
  literal,
  nullable,
  type Parser,
  shape,
  string,
} from '../../../domain/shared/schema.ts';
import { DRAFT_VERSION, type FeatDraft, STEP_IDS, type WizardState } from './draft.ts';

export const DRAFT_STORAGE_KEY = 'bedian.characterDraft.v1';

const strings = list(string);
const ability = literal('str', 'dex', 'con', 'int', 'wis', 'cha');
const step = literal(...STEP_IDS);

const byAbility = <T>(parse: Parser<T>) =>
  shape({ str: parse, dex: parse, con: parse, int: parse, wis: parse, cha: parse });

const featDraft: Parser<FeatDraft> = shape({
  listClassId: nullable(string),
  abilityId: nullable(ability),
  cantripIds: strings,
  spellIds: strings,
  skillIds: strings,
  toolIds: strings,
});

const parseStored = shape({
  version: integer,
  userId: string,
  draft: shape({
    seed: integer,
    characterId: string,
    classId: nullable(string),
    backgroundId: nullable(string),
    speciesId: nullable(string),
    speciesChoices: dictionary(string),
    speciesAbility: nullable(ability),
    alignmentId: nullable(string),
    languageIds: strings,
    method: literal('standard-array', 'point-buy', 'rolled'),
    slots: byAbility(nullable(integer)),
    pointBuy: byAbility(integer),
    increaseMode: literal('two-one', 'one-one-one'),
    increasePlusTwo: nullable(ability),
    increasePlusOne: nullable(ability),
    skillIds: strings,
    expertiseSkillIds: strings,
    toolIds: strings,
    backgroundToolId: nullable(string),
    featureChoices: dictionary(dictionary(strings)),
    masteryIds: strings,
    backgroundFeat: featDraft,
    speciesFeat: featDraft,
    classPackageId: nullable(string),
    backgroundPackageId: nullable(string),
    categoryItems: dictionary(string),
    purchases: list(shape({ itemId: string, quantity: integer })),
    spells: shape({ cantripIds: strings, preparedIds: strings, spellbookIds: strings }),
    name: string,
    gender: nullable(literal('feminine', 'masculine', 'neutral')),
    personality: shape({
      traits: string,
      ideals: string,
      bonds: string,
      flaws: string,
      relationships: string,
    }),
  }),
  step,
  visited: list(step),
});

export type DraftRead =
  | { readonly kind: 'none' }
  | { readonly kind: 'corrupt' }
  | { readonly kind: 'found'; readonly state: WizardState };

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;
type RemovableStorage = Pick<Storage, 'removeItem'>;

/** The draft left in the browser by this person: nothing, something that cannot be read, or the draft itself. */
export function readDraft(storage: ReadableStorage | null, userId: string): DraftRead {
  let raw: string | null | undefined;
  try {
    // Stryker disable next-line OptionalChaining: with no storage the call throws and is caught as a refusal, which reads the same
    raw = storage?.getItem(DRAFT_STORAGE_KEY);
  } catch {
    // A browser that refuses the read has no draft to give; raw stays unset.
  }
  if (typeof raw !== 'string') return { kind: 'none' };
  try {
    const stored = parseStored(JSON.parse(raw));
    if (stored.version !== DRAFT_VERSION) return { kind: 'corrupt' };
    if (stored.userId !== userId) return { kind: 'none' };
    const { draft, step, visited } = stored;
    return { kind: 'found', state: { draft, cleared: null, step, visited } };
  } catch {
    return { kind: 'corrupt' };
  }
}

export function saveDraft(
  storage: WritableStorage | null,
  state: WizardState,
  userId: string,
): void {
  const { draft, step, visited } = state;
  try {
    // Stryker disable next-line OptionalChaining: with no storage the call throws and is swallowed below, as a refusal is
    storage?.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({ version: DRAFT_VERSION, userId, draft, step, visited }),
    );
  } catch {
    // Private browsing may refuse writes; the draft still lives on this page.
  }
}

export function clearDraft(storage: RemovableStorage | null): void {
  try {
    // Stryker disable next-line OptionalChaining: with no storage the call throws and is swallowed below, as a refusal is
    storage?.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Nothing to clean if the browser refuses.
  }
}

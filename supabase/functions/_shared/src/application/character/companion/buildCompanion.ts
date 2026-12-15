// Generated from src/application/character/companion/buildCompanion.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { removeUncleanText } from '../../../domain/board/cleanText.ts';
import type { GrammaticalGender } from '../../../domain/character/Character.ts';
import {
  type CompanionPersonality,
  parseCompanionPersonality,
  sheetPersonality,
} from '../../../domain/character/companionPersonality.ts';
import type { AbilityId, RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { trimSpaces } from '../../../domain/shared/trimSpaces.ts';
import type { DraftIssue } from '../../ai/dossierPrompt.ts';
import type { GeneratedCompanion } from '../../campaign/companion/CompanionWriter.ts';
import { levelUpTo } from '../levelUp/autoLevel.ts';
import { fillDraft } from '../wizard/autofill.ts';
import { buildCharacter } from '../wizard/build.ts';
import { classOf } from '../wizard/catalogue.ts';
import { type Selection, skillSelection } from '../wizard/classChoices.ts';
import { ABILITY_IDS, emptyDraft, type StepId, type WizardDraft } from '../wizard/draft.ts';
import { createWizardReducer, type WizardAction } from '../wizard/reducer.ts';
import { isError, MAX_NAME_LENGTH, validateDraft } from '../wizard/validate.ts';

export const GENDERS: readonly GrammaticalGender[] = ['feminine', 'masculine', 'neutral'];

/** What the model decides about a companion; everything else the profile offers is filled in by the code. */
export type CompanionChoices = {
  name: string;
  gender: GrammaticalGender;
  speciesId: string;
  classId: string;
  subclassId: string | null;
  backgroundId: string;
  alignmentId: string;
  /** The six abilities, from the one that gets the highest score of the standard array to the lowest. */
  abilityOrder: readonly AbilityId[];
  plusTwo: AbilityId;
  plusOne: AbilityId;
  skillIds: readonly string[];
  personality: CompanionPersonality;
};

type Read<T> = { value: T; issues: DraftIssue[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const notOffered = (path: string, detail: unknown): DraftIssue => ({
  path,
  reason: 'not_offered',
  detail: String(detail),
});

/** The id, when it is one of those offered; otherwise the issue, and an empty id the rest of the checks can skip. */
function readId(value: unknown, path: string, offered: readonly string[]): Read<string> {
  return offered.includes(value as string)
    ? { value: value as string, issues: [] }
    : { value: '', issues: [notOffered(path, value)] };
}

function readName(value: unknown): Read<string> {
  const text =
    typeof value === 'string' ? trimSpaces(removeUncleanText(value.replace(/[\t\n]/g, ' '))) : '';
  // Counted as the wizard counts it (UTF-16 units), so what is read here is never refused when it is validated.
  const long = text.length > MAX_NAME_LENGTH;
  return {
    value: text,
    issues:
      text === '' || long ? [{ path: 'name', reason: text === '' ? 'too_short' : 'too_long' }] : [],
  };
}

/** Its value is read only when there are no issues. */
function readAbilityOrder(value: unknown): Read<readonly AbilityId[]> {
  const valid =
    Array.isArray(value) &&
    value.length === ABILITY_IDS.length &&
    ABILITY_IDS.every((id) => value.includes(id));
  return {
    value: value as AbilityId[],
    issues: valid ? [] : [{ path: 'abilityOrder', reason: 'not_each_ability_once' }],
  };
}

/** Its value is read only when there are no issues. With no class there is nothing to check the skills against. */
function readSkills(value: unknown, selection: Selection | null): Read<string[]> {
  const skills = Array.isArray(value) ? (value as unknown[]) : [];
  if (selection === null) return { value: skills as string[], issues: [] };
  const { offered, max } = selection;
  const issues: DraftIssue[] = [
    ...skills.flatMap((skill) =>
      offered.includes(skill as string) ? [] : [notOffered('skillIds', skill)],
    ),
    ...(new Set(skills).size === skills.length ? [] : [{ path: 'skillIds', reason: 'repeated' }]),
    ...(skills.length > max ? [{ path: 'skillIds', reason: 'too_many' }] : []),
  ];
  return { value: skills as string[], issues };
}

/**
 * Checks what the model answered against the rules of the profile: every id must be one of those
 * offered. It says what is wrong with each answer, so the model can be asked to fix it.
 */
export function readChoices(
  raw: unknown,
  profile: RuleProfile,
): { ok: true; choices: CompanionChoices } | { ok: false; issues: DraftIssue[] } {
  if (!isRecord(raw)) return { ok: false, issues: [{ path: '', reason: 'not_an_object' }] };
  const idsOf = (table: readonly { id: string }[]) => table.map(({ id }) => id);
  const name = readName(raw.name);
  const gender = readId(raw.gender, 'gender', GENDERS);
  const species = readId(raw.speciesId, 'speciesId', idsOf(profile.species));
  const klass = readId(raw.classId, 'classId', idsOf(profile.classes));
  const background = readId(raw.backgroundId, 'backgroundId', idsOf(profile.backgrounds));
  const alignment = readId(raw.alignmentId, 'alignmentId', idsOf(profile.alignments));
  const definition = classOf(profile, klass.value);
  const subclass =
    raw.subclassId === '' || raw.subclassId === undefined
      ? { value: null, issues: [] }
      : readId(
          raw.subclassId,
          'subclassId',
          profile.classes
            .filter(({ id }) => id === klass.value)
            .flatMap(({ subclasses }) => idsOf(subclasses)),
        );
  const order = readAbilityOrder(raw.abilityOrder);
  const abilityOptions = profile.backgrounds
    .filter(({ id }) => id === background.value)
    .flatMap(({ abilityOptions: options }) => options);
  const increases = isRecord(raw.increases) ? raw.increases : {};
  const plusTwo = readId(increases.plusTwo, 'increases.plusTwo', abilityOptions);
  const plusOne = readId(increases.plusOne, 'increases.plusOne', abilityOptions);
  const same =
    plusTwo.value !== '' && plusTwo.value === plusOne.value
      ? [{ path: 'increases', reason: 'same_ability_twice' }]
      : [];
  const skills = readSkills(
    raw.skillIds,
    definition === null ? null : skillSelection(definition, profile),
  );
  const personality = parseCompanionPersonality(raw.personality);
  const issues = [
    ...name.issues,
    ...gender.issues,
    ...species.issues,
    ...klass.issues,
    ...subclass.issues,
    ...background.issues,
    ...alignment.issues,
    ...order.issues,
    ...plusTwo.issues,
    ...plusOne.issues,
    ...same,
    ...skills.issues,
  ];
  if (!personality.ok) return { ok: false, issues: [...issues, ...personality.issues] };
  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    choices: {
      name: name.value,
      gender: gender.value as GrammaticalGender,
      speciesId: species.value,
      classId: klass.value,
      subclassId: subclass.value,
      backgroundId: background.value,
      alignmentId: alignment.value,
      abilityOrder: order.value,
      plusTwo: plusTwo.value as AbilityId,
      plusOne: plusOne.value as AbilityId,
      skillIds: skills.value,
      personality: personality.personality,
    },
  };
}

const STEP: StepId = 'class';

/** The slot of the standard array each ability takes, the best score going to the first of the order. */
function slotsOf(order: readonly AbilityId[], array: readonly number[]): WizardAction[] {
  const best = [...array].sort((a, b) => b - a);
  return order.map((abilityId, rank) => ({
    type: 'assign-score',
    abilityId,
    slot: array.indexOf(best[rank] as number),
  }));
}

function draftOf(choices: CompanionChoices, profile: RuleProfile, id: string): WizardDraft {
  const sheet = sheetPersonality(choices.personality);
  const actions: WizardAction[] = [
    { type: 'select-class', classId: choices.classId },
    { type: 'select-species', speciesId: choices.speciesId },
    { type: 'select-background', backgroundId: choices.backgroundId },
    { type: 'set-alignment', alignmentId: choices.alignmentId },
    ...slotsOf(choices.abilityOrder, profile.abilityScoreGeneration.standardArray),
    { type: 'set-increase', which: 'plus-two', abilityId: choices.plusTwo },
    // Stryker disable next-line StringLiteral: the reducer takes whatever is not 'plus-two' as 'plus-one'
    { type: 'set-increase', which: 'plus-one', abilityId: choices.plusOne },
    ...choices.skillIds.map(
      (skillId) => ({ type: 'toggle', field: 'skillIds', id: skillId }) as const,
    ),
    { type: 'set-name', name: choices.name },
    { type: 'set-gender', gender: choices.gender },
    ...(['traits', 'ideals', 'bonds', 'flaws', 'relationships'] as const).map(
      (field) => ({ type: 'set-personality', field, text: sheet[field] }) as const,
    ),
  ];
  const reduce = createWizardReducer(profile);
  // Stryker disable next-line ArrayDeclaration: the visited steps only feed the indicator of the wizard, the draft does not depend on them
  const start = { draft: emptyDraft(0, id), cleared: null, step: STEP, visited: [STEP] };
  return fillDraft(actions.reduce(reduce, start).draft, profile);
}

/**
 * The companion the choices make: the choices go through the same reducer, validation and `build`
 * as the wizard of the character sheet, the rest of the wizard's picks are filled with what the
 * profile offers first, and the character rises to `level` taking the first option at every pick
 * but the subclass. Whatever the rules refuse is reported as an issue.
 */
export function buildCompanion(
  choices: CompanionChoices,
  profile: RuleProfile,
  level: number,
  newId: () => string,
): { ok: true; companion: GeneratedCompanion } | { ok: false; issues: DraftIssue[] } {
  const draft = draftOf(choices, profile, newId());
  const refused = validateDraft(draft, profile)
    .filter(isError)
    .map(({ code, subject }) => ({ path: subject, reason: code }));
  if (refused.length > 0) return { ok: false, issues: refused };
  const grown = levelUpTo(
    buildCharacter(draft, profile) as NonNullable<ReturnType<typeof buildCharacter>>,
    profile,
    level,
    choices.subclassId,
  );
  if (!grown.ok) {
    return {
      ok: false,
      issues: grown.issues.map(({ code, subject }) => ({
        path: 'level',
        reason: code,
        detail: subject,
      })),
    };
  }
  return { ok: true, companion: { character: grown.character, personality: choices.personality } };
}

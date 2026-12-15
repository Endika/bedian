// Generated from src/application/character/wizard/validate.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { validateCreation } from '../../../domain/character/creation.ts';
import {
  type IssueSeverity,
  issueIf,
  type ValidationIssue,
  type ValidationIssueCode,
} from '../../../domain/character/ValidationIssue.ts';
import type { RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { buildCharacter } from './build.ts';
import { classOf } from './catalogue.ts';
import {
  expertiseSelection,
  languageSelection,
  levelOneRequests,
  skillSelection,
} from './classChoices.ts';
import type { StepId, WizardDraft } from './draft.ts';
import {
  backgroundOf,
  listClassesOf,
  originFeats,
  proficientSkills,
  skillOfSpecies,
  speciesGivesSpells,
  speciesOf,
} from './origin.ts';

export const MAX_NAME_LENGTH = 60;
export const MAX_PERSONALITY_LENGTH = 600;
export const MAX_NOTES_LENGTH = 4000;

/** What the wizard itself asks for, besides what the rules of the profile ask. */
export type WizardOwnCode =
  | 'name-missing'
  | 'name-too-long'
  | 'gender-missing'
  | 'personality-too-long'
  | 'notes-too-long'
  | 'species-ability-missing'
  | 'feat-list-missing'
  | 'feat-ability-missing';

export type WizardIssueCode = ValidationIssueCode | WizardOwnCode;

export interface WizardIssue extends Omit<ValidationIssue, 'code'> {
  readonly code: WizardIssueCode;
  readonly severity: IssueSeverity;
  /** Where to put it right when that is not where its code says: by where the pick that caused it was made. */
  readonly step?: StepId;
}

const own = (code: WizardOwnCode, subject: string): WizardIssue => ({
  code,
  subject,
  severity: 'error',
});

function featPickIssues(draft: WizardDraft, profile: RuleProfile): WizardIssue[] {
  const background = backgroundOf(profile, draft.backgroundId);
  return originFeats(draft, profile).flatMap(({ source, feat, spec, draft: picks }) =>
    spec === null || spec.kind !== 'spells'
      ? []
      : [
          ...(picks.listClassId === null && listClassesOf(source, spec, background).length > 1
            ? [own('feat-list-missing', feat.id)]
            : []),
          ...(picks.abilityId === null ? [own('feat-ability-missing', feat.id)] : []),
        ],
  );
}

function speciesAbilityIssues(draft: WizardDraft, profile: RuleProfile): WizardIssue[] {
  const species = speciesOf(profile, draft.speciesId);
  // speciesGivesSpells is false without a species; the check is here for the type of species.id.
  // Stryker disable next-line ConditionalExpression: equivalent, see above
  return species !== null &&
    speciesGivesSpells(species, draft.speciesChoices) &&
    draft.speciesAbility === null
    ? [own('species-ability-missing', species.id)]
    : [];
}

function ownIssues(draft: WizardDraft): WizardIssue[] {
  return [
    ...(draft.name.trim() === '' ? [own('name-missing', 'name')] : []),
    ...(draft.name.trim().length > MAX_NAME_LENGTH ? [own('name-too-long', 'name')] : []),
    ...(draft.gender === null ? [own('gender-missing', 'gender')] : []),
    ...Object.entries(draft.personality)
      .filter(([, text]) => text.trim().length > MAX_PERSONALITY_LENGTH)
      .map(([field]) => own('personality-too-long', field)),
  ];
}

type Class = NonNullable<ReturnType<typeof classOf>>;
type Count = (
  klass: Class,
  draft: WizardDraft,
  profile: RuleProfile,
  subject: string,
) => number | undefined;

/** The count the rules of the class expect, for the problems whose rules do not say it. */
const EXPECTED: Partial<Record<WizardIssueCode, Count>> = {
  'skill-count-mismatch': (klass, _draft, profile) => skillSelection(klass, profile).max,
  'expertise-count-mismatch': (klass, draft, profile) =>
    expertiseSelection(klass, proficientSkills(draft, profile)).max,
  'language-count-mismatch': (klass, _draft, profile) => languageSelection(klass, profile).max,
  'feature-choice-count-mismatch': (klass, _draft, _profile, subject) =>
    levelOneRequests(klass).find(({ featureId, choice }) => `${featureId}.${choice.id}` === subject)
      ?.count,
};

const withExpected = (
  found: WizardIssue,
  draft: WizardDraft,
  profile: RuleProfile,
  klass: Class,
): WizardIssue => {
  const expected = EXPECTED[found.code]?.(klass, draft, profile, found.subject);
  return expected === undefined ? found : { ...found, expected };
};

/** Which of the packages of the draft are not offered, in the order the rules report them: "class" and "background". */
function unknownPackages(draft: WizardDraft, profile: RuleProfile): string[] {
  // The background comes last, so an extra name here is never read: only the class can shift the order.
  // Stryker disable next-line ArrowFunction,ConditionalExpression: equivalent, see above
  const chosenBackgrounds = profile.backgrounds.filter(({ id }) => id === draft.backgroundId);
  const named: readonly (readonly [string, readonly { readonly id: string }[], string | null])[] = [
    [
      'class',
      profile.classes
        .filter(({ id }) => id === draft.classId)
        .flatMap(({ startingEquipment }) => startingEquipment),
      draft.classPackageId,
    ],
    [
      'background',
      chosenBackgrounds.flatMap(({ equipment }) => equipment),
      draft.backgroundPackageId,
    ],
  ];
  return named
    .filter(([, packages, chosen]) => !packages.some(({ id }) => id === chosen))
    .map(([which]) => which);
}

/** Whether the skill is repeated by the pick of the species alone, which is made in the origin step. */
function repeatedBySpecies(draft: WizardDraft, profile: RuleProfile, skillId: string): boolean {
  const picked = skillOfSpecies(speciesOf(profile, draft.speciesId), draft);
  const elsewhere = [
    ...draft.skillIds,
    ...originFeats(draft, profile).flatMap(({ draft: picks }) => picks.skillIds),
  ];
  return picked.includes(skillId) && !elsewhere.includes(skillId);
}

/** Says which package is missing, and sends a skill that only the species repeats to where it is picked. */
function located(
  issues: readonly WizardIssue[],
  draft: WizardDraft,
  profile: RuleProfile,
): WizardIssue[] {
  const packages = issues.filter(({ code }) => code === 'equipment-package-unknown');
  const unknown = unknownPackages(draft, profile);
  return issues.map((found) => {
    if (found.code === 'equipment-package-unknown') {
      return { ...found, subject: unknown[packages.indexOf(found)] as string };
    }
    // Only a redundant skill has a skill as its subject, so the code check only spares the lookup.
    // Stryker disable next-line ConditionalExpression: equivalent, see above
    return found.code === 'skill-redundant' && repeatedBySpecies(draft, profile, found.subject)
      ? { ...found, step: 'origin' }
      : found;
  });
}

/** Everything that keeps the draft from being a valid new character, errors and warnings, by the rules of the profile. */
export function validateDraft(draft: WizardDraft, profile: RuleProfile): WizardIssue[] {
  const character = buildCharacter(draft, profile);
  const klass = classOf(profile, draft.classId);
  const missing: ValidationIssue[] = [
    ...issueIf(klass === null, 'no-class', 'class'),
    ...issueIf(speciesOf(profile, draft.speciesId) === null, 'unknown-species', 'species'),
    ...issueIf(
      backgroundOf(profile, draft.backgroundId) === null,
      'unknown-background',
      'background',
    ),
  ];
  return [
    ...located(
      (character === null ? missing : validateCreation(character, profile)).map((found) =>
        withExpected(found, draft, profile, klass as Class),
      ),
      draft,
      profile,
    ),
    ...featPickIssues(draft, profile),
    ...speciesAbilityIssues(draft, profile),
    ...ownIssues(draft),
  ];
}
export const isError = ({ severity }: WizardIssue): boolean => severity === 'error';

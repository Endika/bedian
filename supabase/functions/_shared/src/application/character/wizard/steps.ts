// Generated from src/application/character/wizard/steps.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { classOf } from './catalogue.ts';
import { STEP_IDS, type StepId, type WizardDraft, type WizardState } from './draft.ts';
import { originFeats } from './origin.ts';
import type { WizardIssue, WizardIssueCode } from './validate.ts';

/** The step each kind of problem is put right in. */
export const STEP_OF_ISSUE: Readonly<Record<WizardIssueCode, StepId>> = {
  'no-class': 'class',
  'invalid-level': 'class',
  'unknown-class': 'class',
  'unknown-subclass': 'class',
  'duplicate-class': 'class',
  'not-level-one': 'class',
  'subclass-before-its-level': 'class',
  'subclass-not-offered': 'class',
  'subclass-required': 'class',
  'unknown-species': 'origin',
  'unknown-background': 'origin',
  'unknown-species-choice': 'origin',
  'species-choice-missing': 'origin',
  'alignment-not-offered': 'origin',
  'unknown-language': 'origin',
  'language-count-mismatch': 'origin',
  'language-not-offered': 'origin',
  'language-redundant': 'origin',
  'standard-array-not-assigned': 'abilities',
  'point-buy-score-out-of-range': 'abilities',
  'point-buy-over-budget': 'abilities',
  'rolled-dice-invalid': 'abilities',
  'rolled-scores-mismatch': 'abilities',
  'background-increase-not-offered': 'abilities',
  'background-increase-invalid': 'abilities',
  'ability-score-above-maximum': 'abilities',
  'unknown-skill': 'proficiencies',
  'skill-count-mismatch': 'proficiencies',
  'skill-not-offered': 'proficiencies',
  'skill-redundant': 'proficiencies',
  'expertise-count-mismatch': 'proficiencies',
  'expertise-not-proficient': 'proficiencies',
  'expertise-duplicate': 'proficiencies',
  'tool-count-mismatch': 'proficiencies',
  'tool-not-offered': 'proficiencies',
  'tool-redundant': 'proficiencies',
  'background-tool-mismatch': 'proficiencies',
  'unknown-class-feature-choice': 'proficiencies',
  'feature-choice-missing': 'proficiencies',
  'feature-choice-unexpected': 'proficiencies',
  'feature-choice-count-mismatch': 'proficiencies',
  'feature-option-not-offered': 'proficiencies',
  'feature-option-duplicate': 'proficiencies',
  'feature-option-prerequisite': 'proficiencies',
  'unknown-feat': 'proficiencies',
  'feat-not-offered': 'proficiencies',
  'feat-prerequisite': 'proficiencies',
  'feat-not-repeatable': 'proficiencies',
  'feat-source-mismatch': 'proficiencies',
  'feat-increase-invalid': 'proficiencies',
  'feat-increase-wasted': 'proficiencies',
  'feat-increase-not-offered': 'proficiencies',
  'fighting-style-swap-invalid': 'proficiencies',
  'feat-choices-missing': 'proficiencies',
  'feat-choices-unexpected': 'proficiencies',
  'feat-choices-mismatch': 'proficiencies',
  'feat-choice-not-offered': 'proficiencies',
  'feat-choice-repeated': 'proficiencies',
  'species-ability-missing': 'origin',
  'feat-list-missing': 'proficiencies',
  'feat-ability-missing': 'proficiencies',
  'replacement-limit-exceeded': 'proficiencies',
  'weapon-mastery-count-mismatch': 'proficiencies',
  'weapon-mastery-not-offered': 'proficiencies',
  'weapon-mastery-duplicate': 'proficiencies',
  'weapon-mastery-class-not-held': 'proficiencies',
  'unknown-item': 'equipment',
  'unknown-currency': 'equipment',
  'several-armors': 'equipment',
  'several-shields': 'equipment',
  'coins-mismatch': 'equipment',
  'purchase-not-sold': 'equipment',
  'equipment-package-unknown': 'equipment',
  'equipment-missing': 'equipment',
  'equipment-not-in-package': 'equipment',
  'equipment-over-budget': 'equipment',
  'unknown-spell': 'spells',
  'spellbook-not-kept': 'spells',
  'feat-choice-count-mismatch': 'proficiencies',
  'cantrip-count-mismatch': 'spells',
  'prepared-count-mismatch': 'spells',
  'spell-not-on-class-list': 'spells',
  'spell-level-too-high': 'spells',
  'prepared-spell-not-in-spellbook': 'spells',
  'spellbook-size-mismatch': 'spells',
  'spellbook-not-allowed': 'spells',
  'bonus-cantrip-count-mismatch': 'spells',
  'cantrip-not-a-cantrip': 'spells',
  'prepared-spell-is-cantrip': 'spells',
  'spell-duplicate': 'spells',
  'cantrip-redundant': 'spells',
  'spells-not-allowed': 'spells',
  'name-missing': 'identity',
  'name-too-long': 'identity',
  'gender-missing': 'identity',
  'personality-too-long': 'identity',
  'notes-too-long': 'identity',
  'hit-points-not-full': 'identity',
  'hit-point-rolls-at-level-one': 'identity',
  'xp-out-of-level': 'identity',
  'max-level': 'identity',
  'not-enough-xp': 'identity',
  'multiclass-prerequisite': 'identity',
  'multiclass-choice-invalid': 'identity',
  'hit-points-roll-out-of-range': 'identity',
};

/** Problems that go to another step than their code says, by what they are about. */
const STEP_OF_SUBJECT: Readonly<
  Partial<Record<WizardIssueCode, Readonly<Record<string, StepId>>>>
> = {
  'feat-choice-count-mismatch': { cantrips: 'spells', spells: 'spells' },
};

/** Where to send someone to put a problem right, in a step that exists for this draft. */
export function stepOfIssue(
  { code, subject, step: own }: Pick<WizardIssue, 'code' | 'subject' | 'step'>,
  steps: readonly StepId[],
): StepId {
  const bySubject = STEP_OF_SUBJECT[code];
  const step =
    own ??
    (bySubject !== undefined && Object.hasOwn(bySubject, subject)
      ? (bySubject[subject] as StepId)
      : STEP_OF_ISSUE[code]);
  return steps.includes(step) ? step : 'proficiencies';
}

/** Steps a character can be made in: the spells step is for a class that casts or a feat that gives spells. */
export function stepsFor(draft: WizardDraft, profile: RuleProfile): readonly StepId[] {
  const klass = classOf(profile, draft.classId);
  const casts =
    (klass !== null && klass.spellcasting !== null) ||
    originFeats(draft, profile).some(({ spec }) => spec !== null && spec.kind === 'spells');
  return STEP_IDS.filter((step) => step !== 'spells' || casts);
}

export type StepStatus = 'current' | 'invalid' | 'complete' | 'pending';

/** How each step looks in the indicator: the one open, one visited with errors, one visited without, or one not visited yet. */
export function stepStatuses(
  state: WizardState,
  steps: readonly StepId[],
  issues: readonly WizardIssue[],
): Record<StepId, StepStatus> {
  const blocked = new Set(
    issues.filter(({ severity }) => severity === 'error').map((found) => stepOfIssue(found, steps)),
  );
  return Object.fromEntries(
    steps.map((step): [StepId, StepStatus] => {
      if (step === state.step) return [step, 'current'];
      if (!state.visited.includes(step)) return [step, 'pending'];
      return [step, blocked.has(step) ? 'invalid' : 'complete'];
    }),
  ) as Record<StepId, StepStatus>;
}

export const STEP_TITLES: Readonly<Record<StepId, string>> = {
  class: 'Clase',
  origin: 'Origen',
  abilities: 'Características',
  proficiencies: 'Competencias y rasgos',
  equipment: 'Equipo',
  spells: 'Conjuros',
  identity: 'Identidad y resumen',
};

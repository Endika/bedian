// Generated from src/domain/character/ValidationIssue.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CharacterRulesReason } from './CharacterRulesError.ts';

/**
 * The domain has no texts for people: the interface maps each code. A reference the profile lacks
 * has its `CharacterRulesError` code.
 */
export type ValidationIssueCode =
  | CharacterRulesReason
  | 'not-level-one'
  | 'subclass-before-its-level'
  | 'subclass-not-offered'
  | 'subclass-required'
  | 'standard-array-not-assigned'
  | 'point-buy-score-out-of-range'
  | 'point-buy-over-budget'
  | 'rolled-dice-invalid'
  | 'rolled-scores-mismatch'
  | 'background-increase-not-offered'
  | 'background-increase-invalid'
  | 'ability-score-above-maximum'
  | 'skill-count-mismatch'
  | 'skill-not-offered'
  | 'skill-redundant'
  | 'expertise-count-mismatch'
  | 'expertise-not-proficient'
  | 'expertise-duplicate'
  | 'tool-count-mismatch'
  | 'tool-not-offered'
  | 'tool-redundant'
  | 'language-count-mismatch'
  | 'language-not-offered'
  | 'language-redundant'
  | 'species-choice-missing'
  | 'feature-choice-missing'
  | 'feature-choice-unexpected'
  | 'feature-choice-count-mismatch'
  | 'feature-option-not-offered'
  | 'feature-option-duplicate'
  | 'feature-option-prerequisite'
  | 'feat-not-offered'
  | 'feat-prerequisite'
  | 'feat-not-repeatable'
  | 'fighting-style-swap-invalid'
  | 'alignment-not-offered'
  | 'coins-mismatch'
  | 'purchase-not-sold'
  | 'spellbook-not-kept'
  | 'background-tool-mismatch'
  | 'feat-choices-missing'
  | 'feat-choices-unexpected'
  | 'feat-choices-mismatch'
  | 'feat-choice-not-offered'
  | 'feat-choice-count-mismatch'
  | 'feat-choice-repeated'
  | 'replacement-limit-exceeded'
  | 'feat-increase-invalid'
  | 'feat-increase-wasted'
  | 'feat-increase-not-offered'
  | 'feat-source-mismatch'
  | 'weapon-mastery-count-mismatch'
  | 'weapon-mastery-not-offered'
  | 'weapon-mastery-duplicate'
  | 'weapon-mastery-class-not-held'
  | 'equipment-package-unknown'
  | 'equipment-missing'
  | 'equipment-not-in-package'
  | 'equipment-over-budget'
  | 'cantrip-count-mismatch'
  | 'prepared-count-mismatch'
  | 'spell-not-on-class-list'
  | 'spell-level-too-high'
  | 'prepared-spell-not-in-spellbook'
  | 'spellbook-size-mismatch'
  | 'spellbook-not-allowed'
  | 'bonus-cantrip-count-mismatch'
  | 'cantrip-not-a-cantrip'
  | 'prepared-spell-is-cantrip'
  | 'spell-duplicate'
  | 'cantrip-redundant'
  | 'spells-not-allowed'
  | 'hit-points-not-full'
  | 'hit-point-rolls-at-level-one'
  | 'xp-out-of-level'
  | 'max-level'
  | 'not-enough-xp'
  | 'multiclass-prerequisite'
  | 'multiclass-choice-invalid'
  | 'hit-points-roll-out-of-range';

export type IssueSeverity = 'error' | 'warning';

export interface ValidationIssue {
  readonly code: ValidationIssueCode;
  readonly subject: string;
  readonly severity: IssueSeverity;
  readonly expected?: number;
}

export const issue = (
  code: ValidationIssueCode,
  subject: string,
  expected?: number,
): ValidationIssue =>
  expected === undefined
    ? { code, subject, severity: 'error' }
    : { code, subject, severity: 'error', expected };

export const warning = (code: ValidationIssueCode, subject: string): ValidationIssue => ({
  code,
  subject,
  severity: 'warning',
});

export const isBlocking = ({ severity }: ValidationIssue): boolean => severity === 'error';

export const issueIf = (
  condition: boolean,
  code: ValidationIssueCode,
  subject: string,
  expected?: number,
): ValidationIssue[] => (condition ? [issue(code, subject, expected)] : []);

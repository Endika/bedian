import type { ValidationIssue } from '../../../src/domain/character/ValidationIssue';

/** The one issue expected: a warning for the redundant picks, an error for the rest. */
export const only = (
  code: ValidationIssue['code'],
  subject: string,
  expected?: number,
): ValidationIssue[] => [
  {
    code,
    subject,
    severity: code.endsWith('-redundant') ? 'warning' : 'error',
    ...(expected === undefined ? {} : { expected }),
  },
];

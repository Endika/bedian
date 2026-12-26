// Generated from src/domain/mechanics/srd/attempt.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { CharacterRulesError } from '../../character/CharacterRulesError.ts';
import { issue, type ValidationIssue } from '../../character/ValidationIssue.ts';

export function attempt<T>(
  action: () => T,
):
  | { readonly value: T; readonly issue: null }
  | { readonly value: null; readonly issue: ValidationIssue } {
  try {
    return { value: action(), issue: null };
  } catch (error) {
    if (!(error instanceof CharacterRulesError)) {
      throw error;
    }
    return { value: null, issue: issue(error.reason, error.reference) };
  }
}

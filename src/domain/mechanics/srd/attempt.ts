import { CharacterRulesError } from '../../character/CharacterRulesError';
import { issue, type ValidationIssue } from '../../character/ValidationIssue';

/** Runs what resolves a character and turns what the profile cannot work out into an issue, leaving any other error alone. */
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

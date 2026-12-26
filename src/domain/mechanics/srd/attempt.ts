import { CharacterRulesError } from '../../character/CharacterRulesError';
import { issue, type ValidationIssue } from '../../character/ValidationIssue';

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

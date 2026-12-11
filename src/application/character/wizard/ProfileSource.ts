import type { RuleProfile } from '../../../domain/rules/RuleProfile';

/** Where the rules a character is made with come from; loading can fail and be tried again. */
export type ProfileSource = {
  load(): Promise<RuleProfile>;
};

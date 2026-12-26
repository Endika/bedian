import type { RuleProfile } from '../../../domain/rules/RuleProfile';

export type ProfileSource = {
  load(): Promise<RuleProfile>;
};

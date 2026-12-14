// Generated from src/application/character/wizard/ProfileSource.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../../../domain/rules/RuleProfile.ts';

/** Where the rules a character is made with come from; loading can fail and be tried again. */
export type ProfileSource = {
  load(): Promise<RuleProfile>;
};

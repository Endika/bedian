// Generated from src/domain/character/CharacterRulesError.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type CharacterRulesReason =
  | 'no-class'
  | 'invalid-level'
  | 'unknown-class'
  | 'unknown-subclass'
  | 'duplicate-class'
  | 'unknown-species-choice'
  | 'unknown-class-feature-choice'
  | 'unknown-species'
  | 'unknown-background'
  | 'unknown-feat'
  | 'unknown-skill'
  | 'unknown-language'
  | 'unknown-item'
  | 'unknown-currency'
  | 'unknown-spell'
  | 'several-armors'
  | 'several-shields';

/** The message is for logs only. */
export class CharacterRulesError extends Error {
  readonly reason: CharacterRulesReason;
  readonly reference: string;

  constructor(reason: CharacterRulesReason, reference: string) {
    super(`${reason}: "${reference}"`);
    this.name = 'CharacterRulesError';
    this.reason = reason;
    this.reference = reference;
  }
}

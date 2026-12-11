// Generated from src/domain/dice/DiceSpecError.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type DiceSpecReason =
  | 'syntax'
  | 'too_long'
  | 'no_dice'
  | 'too_many_dice'
  | 'bad_sides'
  | 'too_many_terms'
  | 'constant_out_of_range'
  | 'bad_keep'
  | 'bad_hit_faces';

/** Notation that is malformed or does not fit the limits. The message is for logs only. */
export class DiceSpecError extends Error {
  readonly reason: DiceSpecReason;

  constructor(reason: DiceSpecReason, notation: string) {
    super(`${reason}: "${notation}"`);
    this.name = 'DiceSpecError';
    this.reason = reason;
  }
}

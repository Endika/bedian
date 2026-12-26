// Generated from src/domain/dice/RollOutcome.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type HitVerdict = 'hits' | 'hits-if-slow' | 'miss';

export type RolledDie = {
  /** Index of the dice term in the spec. */
  term: number;
  sides: number;
  value: number;
  /** Left out of the total by a keep rule. */
  discarded: boolean;
};

export type RollOutcome = {
  dice: readonly RolledDie[];
  total: number;
  /** Null when the spec has no comparison. */
  success: boolean | null;
  /** The house hit-face rule; null when the spec has no hit faces. */
  hit: HitVerdict | null;
};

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
  /** Whether the total passes the comparison; null when the spec has none. */
  success: boolean | null;
  /** The house hit-face verdict; null when the spec has no hit faces. */
  hit: HitVerdict | null;
};

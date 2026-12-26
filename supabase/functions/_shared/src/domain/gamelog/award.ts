// Generated from src/domain/gamelog/award.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** Got, or gave up when the amount is below zero. */
export type AwardLine = {
  readonly of: 'coins' | 'item' | 'xp' | 'spell' | 'free-spell' | 'slots' | 'sorcery';
  /**
   * Coin abbreviation or name of the thing or spell, in the table's language; empty for experience.
   */
  readonly what: string;
  /**
   * Never zero. For a spell, the slot level it took, or its own when none, 1 for a cantrip. Sorcery
   * points are negative when spent.
   */
  readonly amount: number;
};

// Generated from src/domain/gamelog/award.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** What a line of the record says that somebody got, or gave up when the amount is below zero. */
export type AwardLine = {
  readonly of: 'coins' | 'item' | 'xp' | 'spell' | 'free-spell' | 'slots' | 'sorcery';
  /** The abbreviation of the coin or the name of the thing, or of the spell cast, in the language of the table; empty for experience. */
  readonly what: string;
  /** Never zero; for a spell, the level of the slot it took, or its own when it took none, and 1 for a cantrip; for sorcery points, below zero when they are spent. */
  readonly amount: number;
};

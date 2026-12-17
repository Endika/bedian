// Generated from src/domain/board/hitPoints.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The most hit points a token may have, as the database allows. */
export const MAX_TOKEN_HP = 9999;

/** How hurt a creature looks to someone who may not know its hit points. */
export const HP_STATES = ['unhurt', 'hurt', 'bloodied', 'down'] as const;
export type HpState = (typeof HP_STATES)[number];

/**
 * Whether the numbers are hit points the database accepts: a maximum from 1 to `MAX_TOKEN_HP`, and what
 * is left from minus `MAX_TOKEN_HP` (a creature may be hurt far past zero) to the maximum.
 */
export const isTokenHp = (current: unknown, max: unknown): boolean =>
  Number.isInteger(current) &&
  Number.isInteger(max) &&
  (max as number) >= 1 &&
  (max as number) <= MAX_TOKEN_HP &&
  (current as number) >= -MAX_TOKEN_HP &&
  (current as number) <= (max as number);

/**
 * How a creature looks from its hit points, as the SRD describes a creature at half its hit points as
 * bloodied: unhurt at full, hurt above half, bloodied from half down to 1, down at 0 or less.
 */
export const hpStateOf = (current: number, max: number): HpState => {
  if (current >= max) return 'unhurt';
  if (current <= 0) return 'down';
  return current * 2 > max ? 'hurt' : 'bloodied';
};

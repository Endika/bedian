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

export type HitPoints = { current: number; max: number };

/** What the game master does to the hit points of a token from its menu. */
export type HpChange =
  | { kind: 'damage'; amount: number | null }
  | { kind: 'heal'; amount: number | null }
  | { kind: 'set'; current: number | null; max: number | null };

/**
 * The hit points after a change, or null when the change asks for something that makes no sense: an
 * amount that is not a whole number of at least 1, or to damage or heal a creature that has none, or hit
 * points that are not valid or are below 0.
 * Damage stops at 0 and healing at the maximum; a creature that is already below 0 is healed from 0.
 */
export function applyHpChange(hp: HitPoints | null, change: HpChange): HitPoints | null {
  if (change.kind === 'set') {
    const { current, max } = change;
    return isTokenHp(current, max) && (current as number) >= 0
      ? { current: current as number, max: max as number }
      : null;
  }
  if (hp === null || !Number.isInteger(change.amount) || (change.amount as number) < 1) return null;
  const current =
    change.kind === 'damage'
      ? Math.max(0, hp.current - (change.amount as number))
      : Math.min(hp.max, Math.max(0, hp.current) + (change.amount as number));
  return { current, max: hp.max };
}

/** The hit points a creature starts with, from the average of its stat block, or null when that is no count the database accepts. */
export const startingHp = (average: number | null): HitPoints | null =>
  isTokenHp(average, average) ? { current: average as number, max: average as number } : null;

/**
 * The hit points a sheet shows as a token has them: what is left from 0 to the most there is, and that
 * most from 1 to what the database accepts. Null when the sheet gives no whole numbers to count.
 */
export function fitHitPoints(current: number, max: number): HitPoints | null {
  if (!Number.isInteger(current) || !Number.isInteger(max) || max < 1) return null;
  const most = Math.min(max, MAX_TOKEN_HP);
  return { current: Math.min(Math.max(current, 0), most), max: most };
}

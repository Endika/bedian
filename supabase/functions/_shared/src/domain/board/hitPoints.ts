// Generated from src/domain/board/hitPoints.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** As the database allows. */
export const MAX_TOKEN_HP = 9999;

export const HP_STATES = ['unhurt', 'hurt', 'bloodied', 'down'] as const;
export type HpState = (typeof HP_STATES)[number];

/**
 * A maximum from 1 and what is left from minus `MAX_TOKEN_HP` (a creature may be hurt far past
 * zero), as the database accepts.
 */
export const isTokenHp = (current: unknown, max: unknown): boolean =>
  Number.isInteger(current) &&
  Number.isInteger(max) &&
  (max as number) >= 1 &&
  (max as number) <= MAX_TOKEN_HP &&
  (current as number) >= -MAX_TOKEN_HP &&
  (current as number) <= (max as number);

/** SRD: at half its hit points a creature is bloodied. */
export const hpStateOf = (current: number, max: number): HpState => {
  if (current >= max) return 'unhurt';
  if (current <= 0) return 'down';
  return current * 2 > max ? 'hurt' : 'bloodied';
};

export type HitPoints = { current: number; max: number };

export type HpChange =
  | { kind: 'damage'; amount: number | null }
  | { kind: 'heal'; amount: number | null }
  | { kind: 'set'; current: number | null; max: number | null };

/**
 * Null when the change makes no sense. Damage stops at 0 and healing at the maximum; a creature
 * below 0 is healed from 0.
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

export const startingHp = (average: number | null): HitPoints | null =>
  isTokenHp(average, average) ? { current: average as number, max: average as number } : null;

export function fitHitPoints(current: number, max: number): HitPoints | null {
  if (!Number.isInteger(current) || !Number.isInteger(max) || max < 1) return null;
  const most = Math.min(max, MAX_TOKEN_HP);
  return { current: Math.min(Math.max(current, 0), most), max: most };
}

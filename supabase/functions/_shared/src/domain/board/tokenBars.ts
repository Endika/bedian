// Generated from src/domain/board/tokenBars.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { trimSpaces } from '../shared/trimSpaces.ts';

const BAR_PLACES = 3;

export const MAX_BAR_NAME = 20;

/** For `current`, `max` and `extra`, as the database allows. */
export const MAX_BAR_VALUE = 9999;

/**
 * Its owner uses it for what they like. `extra` sits on top of `max` («15/10 (+5)»), as a potion
 * may give. The owner and the game master always see it; the table only if `shown`.
 */
export type TokenBar = {
  name: string;
  current: number;
  max: number;
  extra: number;
  shown: boolean;
};

/** Always `BAR_PLACES` long; null is an empty place. */
export type TokenBars = readonly (TokenBar | null)[];

export const NO_BARS: TokenBars = [null, null, null];

const isCount = (value: unknown, least: number): value is number =>
  Number.isInteger(value) && (value as number) >= least && (value as number) <= MAX_BAR_VALUE;

/** Exactly the five keys, as the database accepts. */
export function isTokenBar(value: unknown): value is TokenBar {
  if (typeof value !== 'object' || value === null || Object.keys(value).length !== 5) return false;
  const { name, current, max, extra, shown } = value as Record<string, unknown>;
  return (
    typeof name === 'string' &&
    name === trimSpaces(name) &&
    [...name].length >= 1 &&
    [...name].length <= MAX_BAR_NAME &&
    typeof shown === 'boolean' &&
    isCount(max, 1) &&
    isCount(current, 0) &&
    current <= max &&
    isCount(extra, 0)
  );
}

export const isTokenBars = (value: unknown): value is TokenBars =>
  Array.isArray(value) &&
  value.length === BAR_PLACES &&
  value.every((bar) => bar === null || isTokenBar(bar));

/**
 * Whoever carries the token reads all its bars, anyone else only the shown ones. The server tells
 * no one more.
 */
export const shownBars = (bars: TokenBars, carried: boolean): TokenBars =>
  bars.map((bar) => (bar !== null && (carried || bar.shown) ? bar : null));

const sameBar = (a: TokenBar | null, b: TokenBar | null): boolean =>
  a === null || b === null
    ? a === b
    : a.name === b.name &&
      a.current === b.current &&
      a.max === b.max &&
      a.extra === b.extra &&
      a.shown === b.shown;

export const sameBars = (a: TokenBars, b: TokenBars): boolean =>
  a.length === b.length && a.every((bar, place) => sameBar(bar, b[place] as TokenBar | null));

const barTotal = (bar: TokenBar): number => bar.current + bar.extra;

/** «15/10 (+5)»: total, maximum and extra. */
export const barText = (bar: TokenBar): string =>
  `${barTotal(bar)}/${bar.max}${bar.extra > 0 ? ` (+${bar.extra})` : ''}`;

/** The extra goes first, then what is left, never below 0. */
export function spendOnBar(bar: TokenBar, amount: number): TokenBar {
  const fromExtra = Math.min(bar.extra, amount);
  return {
    ...bar,
    extra: bar.extra - fromExtra,
    current: Math.max(0, bar.current - (amount - fromExtra)),
  };
}

export const recoverOnBar = (bar: TokenBar, amount: number): TokenBar => ({
  ...bar,
  current: Math.min(bar.max, bar.current + amount),
});

/**
 * From 0 to 1. The bar is as long as `max`, or as the total when that is more, so the extra shows
 * beyond.
 */
export function barShares(bar: TokenBar): { left: number; extra: number } {
  const whole = Math.max(bar.max, barTotal(bar));
  return { left: bar.current / whole, extra: bar.extra / whole };
}

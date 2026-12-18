// Generated from src/domain/board/tokenBars.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { trimSpaces } from '../shared/trimSpaces.ts';

/** The places for bars on a token, as the database allows. */
const BAR_PLACES = 3;

/** The most characters in the name of a bar, as the database allows. */
export const MAX_BAR_NAME = 20;

/** The most a bar, or what is on top of it, may count, as the database allows. */
export const MAX_BAR_VALUE = 9999;

/**
 * A bar of a token that its person uses for what they like: what is left from 0 to `max`, and `extra` on
 * top of it, which a potion may give beyond the most («15/10 (+5)»). `shown` is whether the whole table
 * sees it: the owner of the token and the game master always do.
 */
export type TokenBar = {
  name: string;
  current: number;
  max: number;
  extra: number;
  shown: boolean;
};

/** The places of the bars of a token, `BAR_PLACES` of them, a null for each one that has none. */
export type TokenBars = readonly (TokenBar | null)[];

/** A token with no bars at all. */
export const NO_BARS: TokenBars = [null, null, null];

const isCount = (value: unknown, least: number): value is number =>
  Number.isInteger(value) && (value as number) >= least && (value as number) <= MAX_BAR_VALUE;

/** Whether `value` is a bar the database accepts, with exactly its five keys. */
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

/** Whether `value` is the three places of the bars of a token. */
export const isTokenBars = (value: unknown): value is TokenBars =>
  Array.isArray(value) &&
  value.length === BAR_PLACES &&
  value.every((bar) => bar === null || isTokenBar(bar));

/**
 * The bars of a token as someone may read them: the whole of them for whoever carries the token, and
 * only those that are shown to the table for anyone else. The server tells no one more than this.
 */
export const shownBars = (bars: TokenBars, carried: boolean): TokenBars =>
  bars.map((bar) => (bar !== null && (carried || bar.shown) ? bar : null));

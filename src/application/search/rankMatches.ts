import { compareNames, matchesTokens, normalizeText, searchTokens } from '../compendium/normalize';

export const RESULT_LIMIT = 30;

export type Ranked<T> = { shown: T[]; total: number };

/** The items whose text has every word of the query, those that begin with it first and then alphabetically, cut at `limit`; `total` counts those before the cut. */
export function rankMatches<T>(
  items: readonly T[],
  query: string,
  textOf: (item: T) => string,
  limit = RESULT_LIMIT,
): Ranked<T> {
  const tokens = searchTokens(query);
  const start = tokens.join(' ');
  const found = items
    .map((item) => ({ item, name: textOf(item), text: normalizeText(textOf(item)) }))
    .filter(({ text }) => matchesTokens(text, tokens));
  found.sort(
    (a, b) =>
      Number(!a.text.startsWith(start)) - Number(!b.text.startsWith(start)) || compareNames(a, b),
  );
  return { shown: found.slice(0, limit).map(({ item }) => item), total: found.length };
}

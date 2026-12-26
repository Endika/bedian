import { compareNames, matchesTokens, normalizeText, searchTokens } from '../compendium/normalize';

export const RESULT_LIMIT = 30;

export type Ranked<T> = { shown: T[]; total: number };

/** Every word of the query; prefix matches first, then alphabetical. `total` is before `limit`. */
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

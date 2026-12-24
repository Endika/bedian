// Generated from src/application/compendium/normalize.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function searchTokens(query: string): string[] {
  return normalizeText(query)
    .split(/\s/)
    .filter((token) => token !== '');
}

export function matchesTokens(haystack: string, tokens: readonly string[]): boolean {
  return tokens.every((token) => haystack.includes(token));
}

/** The options of a list in Spanish order, whatever the order of the data. */
export const byLabel = <O extends { readonly label: string }>(options: readonly O[]): O[] =>
  [...options].sort((a, b) => a.label.localeCompare(b.label, 'es'));

export function compareNames(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, 'es');
}

// Generated from src/application/shared/lists.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The lists of a sentence, joined here because some browsers never turn «y» into «e» nor «o» into «u». */

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '');

const joined = (items: readonly string[], link: (last: string) => string): string => {
  const last = items.at(-1);
  if (last === undefined) return '';
  const rest = items.slice(0, -1);
  return rest.length === 0 ? last : `${rest.join(', ')} ${link(plain(last))} ${last}`;
};

/** «A y B», «A, B y C», and «A e Isla» before the sound of an i. */
export const andList = (items: readonly string[]): string =>
  joined(items, (last) => (/^(i|hi(?![aeo]))/i.test(last) ? 'e' : 'y'));

/** «A o B», «A, B o C», and «A u Oso» before the sound of an o. */
export const orList = (items: readonly string[]): string =>
  joined(items, (last) => (/^h?o/i.test(last) ? 'u' : 'o'));

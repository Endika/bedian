// Generated from src/application/shared/lists.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** Some browsers never turn «y» into «e» nor «o» into «u». */

const joined = (items: readonly string[], link: (last: string) => string): string => {
  const last = items.at(-1);
  if (last === undefined) return '';
  const rest = items.slice(0, -1);
  return rest.length === 0 ? last : `${rest.join(', ')} ${link(last)} ${last}`;
};

/** «e» before the sound of an i. */
export const andList = (items: readonly string[]): string =>
  joined(items, (last) => (/^(h?í|i|hi(?![aeo]))/i.test(last) ? 'e' : 'y'));

/** «u» before the sound of an o. */
export const orList = (items: readonly string[]): string =>
  joined(items, (last) => (/^h?[oó]/i.test(last) ? 'u' : 'o'));

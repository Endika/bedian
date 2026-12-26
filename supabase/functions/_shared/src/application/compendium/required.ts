// Generated from src/application/compendium/required.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** A gap in the data is a bug, not a blank cell. */
export function required<T>(list: readonly T[], index: number): T {
  const item = list[index];
  if (item === undefined) throw new RangeError(`Missing item at ${index}`);
  return item;
}

// Generated from src/domain/shared/lists.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const repeated = (ids: readonly string[]): string[] =>
  ids.filter((id, index) => ids.indexOf(id) !== index);

export const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

export const byDescending = (a: number, b: number): number => b - a;

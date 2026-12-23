// Generated from src/application/shared/plural.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

export const counted = (n: number, one: string, many: string): string =>
  `${n} ${plural(n, one, many)}`;

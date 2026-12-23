// Generated from src/domain/shared/clamp.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

// Generated from src/infrastructure/ai/jsonShape.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value instanceof Object && !Array.isArray(value);

/** A token count the provider reported, or 0 when it did not. */
export const count = (value: unknown): number => (typeof value === 'number' ? value : 0);

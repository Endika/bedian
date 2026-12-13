// Generated from src/server/record.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

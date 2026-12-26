// Generated from src/server/ByProfile.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** What a rule profile has of something, or null for a profile this server does not know. */
export type ByProfile<T> = (profileId: string) => T | null;

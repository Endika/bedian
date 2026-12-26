// Generated from src/domain/shared/trimSpaces.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** Only spaces, as the database's `btrim` does. */
export const trimSpaces = (text: string): string => text.replace(/^ +| +$/g, '');

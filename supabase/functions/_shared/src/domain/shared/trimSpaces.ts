// Generated from src/domain/shared/trimSpaces.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The text without the spaces around it, and only spaces, as the database's `btrim` takes them. */
export const trimSpaces = (text: string): string => text.replace(/^ +| +$/g, '');

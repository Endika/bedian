// Generated from src/domain/campaign/dossier/draftRequest.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The screen and the server check the same limits. */
export const MAX_REQUEST_LENGTH = 500;
export const MAX_PLAYERS = 12;
export const MAX_CHARACTER_LEVEL = 20;

/** Sent as `action` to the `gm` function to ask for a dossier instead of a turn. */
export const DRAFT_ACTION = 'draft-dossier';

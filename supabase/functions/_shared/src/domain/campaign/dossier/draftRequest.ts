// Generated from src/domain/campaign/dossier/draftRequest.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** What a request to draft a dossier may hold; the screen and the server check the same limits. */
export const MAX_REQUEST_LENGTH = 500;
export const MAX_PLAYERS = 12;
export const MAX_CHARACTER_LEVEL = 20;

/** What the `gm` function is told in `action` when it is asked for a dossier instead of a turn. */
export const DRAFT_ACTION = 'draft-dossier';

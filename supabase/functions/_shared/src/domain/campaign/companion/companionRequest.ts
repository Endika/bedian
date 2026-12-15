// Generated from src/domain/campaign/companion/companionRequest.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** What the `gm` function is told in `action` when it is asked for a companion instead of a turn. */
export const COMPANION_ACTION = 'draft-companion';

/** The longest concept a game master may give a companion, in characters; the screen and the server check the same limit. */
export const MAX_CONCEPT_LENGTH = 300;

/** A table has at most this many AI companions. */
export const MAX_AI_COMPANIONS = 3;

/** What the `gm` function is told in `action` when an AI companion is to play a turn. */
export const COMPANION_TURN_ACTION = 'companion-turn';

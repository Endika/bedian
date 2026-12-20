// Generated from src/infrastructure/supabase/aiCast.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** What a read of the characters cast in the AI seats of a table asks for: every one of them is played by the AI. */
export const AI_CAST_COLUMNS =
  'seat_id, character_id, campaign_seats!inner(campaign_id, controller)';

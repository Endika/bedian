// Generated from src/infrastructure/supabase/serverSessionResumer.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SessionResumer } from '../../server/gamelog/ports.ts';

export type ServerSessionResumerApi = {
  rpc(fn: 'session_resume', args: { p_campaign: string }): PromiseLike<unknown>;
};

/** The database decides whether it opens; a failure is ignored, as the message matters more. */
export function createServerSessionResumer(api: ServerSessionResumerApi): SessionResumer {
  return {
    async resume(campaignId) {
      await api.rpc('session_resume', { p_campaign: campaignId });
    },
  };
}

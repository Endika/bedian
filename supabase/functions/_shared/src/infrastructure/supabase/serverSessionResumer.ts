// Generated from src/infrastructure/supabase/serverSessionResumer.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SessionResumer } from '../../server/gamelog/ports.ts';

/** The slice of a service-role Supabase client that opens the next session of a table the AI runs. */
export type ServerSessionResumerApi = {
  rpc(fn: 'session_resume', args: { p_campaign: string }): PromiseLike<unknown>;
};

/** Whether it opens is for the database to say. A failure is let go: the message matters more than its session. */
export function createServerSessionResumer(api: ServerSessionResumerApi): SessionResumer {
  return {
    async resume(campaignId) {
      await api.rpc('session_resume', { p_campaign: campaignId });
    },
  };
}

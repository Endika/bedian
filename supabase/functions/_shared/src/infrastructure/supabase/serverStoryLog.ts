// Generated from src/infrastructure/supabase/serverStoryLog.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { StoryLog } from '../../server/turn/turnPorts.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/**
 * The slice of a service-role Supabase client that asks how far a story has gone. It bypasses row
 * level security, so it must only ever be built inside a server host, never in the browser bundle.
 */
export type ServerStoryApi = {
  from(table: 'game_events'): {
    select(columns: 'seq'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        or(filter: string): {
          limit(count: 1): Reply<{ seq: number }[]>;
        };
        eq(
          column: 'kind',
          value: 'map_wanted',
        ): {
          order(
            column: 'seq',
            options: { ascending: false },
          ): {
            limit(count: 1): Reply<{ seq: number }[]>;
          };
        };
      };
    };
  };
};

/** What the story is made of: what the game master tells, and what a person does or says in character. */
export const BEGUN_FILTER =
  'kind.in.(narration,speech),and(kind.eq.message,body->>style.in.(action,speech))';

export function createServerStoryLog(api: ServerStoryApi): StoryLog {
  return {
    async begun(campaignId) {
      const { data, error } = await api
        .from('game_events')
        .select('seq')
        .eq('campaign_id', campaignId)
        .or(BEGUN_FILTER)
        .limit(1);
      if (error || data === null) throw new Error('story lookup failed');
      return data.length > 0;
    },
    async mapAsked(campaignId) {
      const { data, error } = await api
        .from('game_events')
        .select('seq')
        .eq('campaign_id', campaignId)
        .eq('kind', 'map_wanted')
        .order('seq', { ascending: false })
        .limit(1);
      if (error || data === null) throw new Error('story lookup failed');
      return data[0]?.seq ?? null;
    },
  };
}

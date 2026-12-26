// Generated from src/infrastructure/supabase/serverSessionMemory.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SessionSummary } from '../../application/ai/renderContext.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/** What the group was told of a session. The only column a companion ever asks for. */
const GROUP_COLUMNS = 'number, summary';
/** What the game master is told: its own summary, the group's for a session that has only that one, or the notes taken while it was played. */
const GM_COLUMNS = 'number, ended_at, summary, summary_gm, session_notes(text)';

type GroupRow = { number: number; summary: string | null };
type GmRow = GroupRow & {
  ended_at: string | null;
  summary_gm: string | null;
  session_notes: { text: string } | null;
};

type Newest<Row> = {
  order(column: 'number', options: { ascending: false }): { limit(count: number): Reply<Row[]> };
};
type Chain<Row> = {
  eq(
    column: 'campaign_id',
    value: string,
  ): Newest<Row> & { eq(column: 'summary_state', value: 'ready'): Newest<Row> };
};

/**
 * The slice of a service-role Supabase client that reads the summaries of the sessions. It bypasses row
 * level security, so it must only ever be built inside a server host, never in the browser bundle. The two
 * readers ask for different columns: the group's never names `summary_gm` nor the notes.
 */
export type SessionMemoryApi = {
  from(table: 'game_sessions'): {
    select(columns: typeof GROUP_COLUMNS): Chain<GroupRow>;
    select(columns: typeof GM_COLUMNS): Chain<GmRow>;
  };
};

/** The newest sessions that are looked at; the budget of the context decides how many of them are shown. */
export const MEMORY_SESSIONS = 10;

export type SessionMemory = {
  /** The summaries for the group, oldest first, of the sessions whose summary is ready. */
  group(campaignId: string): Promise<SessionSummary[]>;
  /** The summaries for the game master, oldest first, and the notes of a session that has none yet. */
  gm(campaignId: string): Promise<SessionSummary[]>;
};

const failed = (): never => {
  throw new Error('session memory lookup failed');
};

async function rowsOf<T>(reply: Reply<T[]>): Promise<T[]> {
  const { data, error } = await reply;
  return error || data === null ? failed() : data;
}

const newest = <Row>(sessions: Newest<Row>): Promise<Row[]> =>
  rowsOf(sessions.order('number', { ascending: false }).limit(MEMORY_SESSIONS));

export function createSessionMemory(api: SessionMemoryApi): SessionMemory {
  return {
    async group(campaignId) {
      const rows = await newest(
        api
          .from('game_sessions')
          .select(GROUP_COLUMNS)
          .eq('campaign_id', campaignId)
          .eq('summary_state', 'ready'),
      );
      return rows
        .flatMap(({ number, summary }) =>
          summary === null ? [] : [{ session: number, text: summary }],
        )
        .reverse();
    },
    async gm(campaignId) {
      const rows = await newest(
        api.from('game_sessions').select(GM_COLUMNS).eq('campaign_id', campaignId),
      );
      return rows
        .flatMap(({ number: session, ended_at, summary, summary_gm, session_notes }) => {
          const text = summary_gm ?? summary ?? session_notes?.text;
          if (!text) return [];
          return [
            ended_at === null ? { session, text, playing: true as const } : { session, text },
          ];
        })
        .reverse();
    },
  };
}

// Generated from src/infrastructure/supabase/serverSessionMemory.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SessionSummary } from '../../application/ai/renderTurns.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/** The only columns a companion ever asks for. */
const GROUP_COLUMNS = 'number, summary';
/** The GM's summary, the group's if that is all there is, or the session's notes. */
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

/** Bypasses row level security: server only, never in the browser bundle. */
export type SessionMemoryApi = {
  from(table: 'game_sessions'): {
    select(columns: typeof GROUP_COLUMNS): Chain<GroupRow>;
    select(columns: typeof GM_COLUMNS): Chain<GmRow>;
  };
};

/** The context budget decides how many are shown. */
export const MEMORY_SESSIONS = 10;

export type SessionMemory = {
  /** Oldest first, ready ones only. */
  group(campaignId: string): Promise<SessionSummary[]>;
  /** Oldest first, with notes for a session with no summary yet. */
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

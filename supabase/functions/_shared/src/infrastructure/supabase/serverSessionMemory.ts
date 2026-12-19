// Generated from src/infrastructure/supabase/serverSessionMemory.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SessionSummary } from '../../application/ai/renderContext.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/** What the group was told of a session. The only column a companion ever asks for. */
const GROUP_COLUMNS = 'number, summary';
/** What the game master is told: its own summary, and the group's for a session that has only that one. */
const GM_COLUMNS = 'number, summary, summary_gm';

type GroupRow = { number: number; summary: string | null };
type GmRow = GroupRow & { summary_gm: string | null };

type Chain<Row> = {
  eq(
    column: 'campaign_id',
    value: string,
  ): {
    eq(
      column: 'summary_state',
      value: 'ready',
    ): {
      order(
        column: 'number',
        options: { ascending: false },
      ): { limit(count: number): Reply<Row[]> };
    };
  };
};

/**
 * The slice of a service-role Supabase client that reads the summaries of the closed sessions. It bypasses row
 * level security, so it must only ever be built inside a server host, never in the browser bundle. The two
 * readers ask for different columns: the group's never names `summary_gm`.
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
  /** The summaries for the game master, oldest first. */
  gm(campaignId: string): Promise<SessionSummary[]>;
};

const failed = (): never => {
  throw new Error('session memory lookup failed');
};

async function rowsOf<T>(reply: Reply<T[]>): Promise<T[]> {
  const { data, error } = await reply;
  return error || data === null ? failed() : data;
}

const summariesOf = <Row extends GroupRow>(
  rows: readonly Row[],
  textOf: (row: Row) => string | null,
): SessionSummary[] =>
  rows
    .flatMap((row) => {
      const text = textOf(row);
      return text === null ? [] : [{ session: row.number, text }];
    })
    .reverse();

export function createSessionMemory(api: SessionMemoryApi): SessionMemory {
  const newest = <Row>(chain: Chain<Row>, campaignId: string) =>
    rowsOf(
      chain
        .eq('campaign_id', campaignId)
        .eq('summary_state', 'ready')
        .order('number', { ascending: false })
        .limit(MEMORY_SESSIONS),
    );
  return {
    async group(campaignId) {
      const rows = await newest(api.from('game_sessions').select(GROUP_COLUMNS), campaignId);
      return summariesOf(rows, (row) => row.summary);
    },
    async gm(campaignId) {
      const rows = await newest(api.from('game_sessions').select(GM_COLUMNS), campaignId);
      return summariesOf(rows, (row) => row.summary_gm ?? row.summary);
    },
  };
}

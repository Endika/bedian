import type {
  GameSession,
  SessionChange,
  SessionError,
  SessionGateway,
  SessionResult,
  SummaryStatus,
} from '../../application/table/SessionGateway';
import { SESSION_COLUMNS, sessionOf } from '../../application/table/sessions';
import { SUMMARISE_ACTION } from '../../domain/campaign/sessionRequest';
import {
  boolean,
  isObject,
  literal,
  Mismatch,
  nullable,
  type Parser,
  readOrNull,
} from '../../domain/shared/schema';
import { codesOf, mapFunctionError } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

type ChangeFunction = 'session_start' | 'session_end' | 'session_close_idle';

export type SupabaseSessionsApi = {
  rpc(fn: ChangeFunction, args: { p_campaign: string }): Reply<unknown>;
  rpc(
    fn: 'game_session_gm_summary',
    args: { p_campaign: string; p_number: number },
  ): Reply<unknown>;
  rpc(
    fn: 'session_summary_edit',
    args: { p_campaign: string; p_number: number; p_summary: string; p_summary_gm: string },
  ): Reply<unknown>;
  /** The `gm` function, which writes the summaries; the local bridge answers it when the app plays against it. */
  functions: { invoke(name: 'gm', options: { body: object }): Reply<unknown> };
  /** Row level security decides who reads: the members. Only the granted columns, by name. */
  from(table: 'game_sessions'): {
    select(columns: typeof SESSION_COLUMNS): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        order(column: 'number', options: { ascending: true }): Reply<unknown>;
      };
    };
  };
};

/** What the database says while the migration of the sessions is not live: the table, the function or a column is not there. */
const MISSING = ['PGRST202', 'PGRST205', '42P01', '42703'];

const CODES = codesOf<Exclude<SessionError, 'forbidden' | 'not_ready' | 'invalid'>>({
  not_found: true,
  unavailable: true,
  bridge_down: true,
});

const UNKNOWN = { ok: false, error: 'unknown' } as const;

function errorOf(error: unknown): SessionError {
  if (error instanceof TypeError) return 'network';
  if (isObject(error) && MISSING.includes(String(error.code))) return 'not_ready';
  if (isObject(error) && error.code === '42501') return 'forbidden';
  return isObject(error) && error.code === '22023' ? 'invalid' : 'unknown';
}

/** Only the two fields are read: the server may say more in a later version. */
const changeOf: Parser<SessionChange> = (value) => {
  if (!isObject(value)) throw new Mismatch();
  return { changed: boolean(value.changed), session: nullable(sessionOf)(value.session) };
};

const status = literal<SummaryStatus>(
  'ready',
  'empty',
  'failed',
  'busy',
  'by_hand',
  'settled',
  'open',
);

/** Only the status is read: the server may say more in a later version. */
const statusOf: Parser<SummaryStatus> = (value) => {
  if (!isObject(value)) throw new Mismatch();
  return status(value.status);
};

/** The sessions of a table over the database: read through the granted columns, changed through functions that only its game master may call. */
export function createSupabaseSessions(api: SupabaseSessionsApi): SessionGateway {
  const guarded = async <T>(run: () => Promise<SessionResult<T>>): Promise<SessionResult<T>> => {
    try {
      return await run();
    } catch (error) {
      return { ok: false, error: errorOf(error) };
    }
  };

  const ask = (fn: ChangeFunction, campaignId: string) =>
    guarded<SessionChange>(async () => {
      const { data, error } = await api.rpc(fn, { p_campaign: campaignId });
      if (error) return { ok: false, error: errorOf(error) };
      const read = readOrNull(changeOf, data);
      return read ? { ok: true, value: read } : UNKNOWN;
    });

  return {
    list: (campaignId) =>
      guarded<readonly GameSession[]>(async () => {
        const { data, error } = await api
          .from('game_sessions')
          .select(SESSION_COLUMNS)
          .eq('campaign_id', campaignId)
          .order('number', { ascending: true });
        if (error) return { ok: false, error: errorOf(error) };
        if (!Array.isArray(data)) return UNKNOWN;
        const sessions = data.map((row) => readOrNull(sessionOf, row));
        return sessions.every((session) => session !== null)
          ? { ok: true, value: sessions }
          : UNKNOWN;
      }),
    start: (campaignId) => ask('session_start', campaignId),
    end: (campaignId) => ask('session_end', campaignId),
    closeIdle: (campaignId) => ask('session_close_idle', campaignId),

    summarise: (campaignId, number, retry) =>
      guarded<SummaryStatus>(async () => {
        const { data, error } = await api.functions.invoke('gm', {
          body: { action: SUMMARISE_ACTION, campaignId, number, retry },
        });
        if (error) return { ok: false, error: await mapFunctionError(error, CODES) };
        const read = readOrNull(statusOf, data);
        return read ? { ok: true, value: read } : UNKNOWN;
      }),

    gmSummary: (campaignId, number) =>
      guarded<string | null>(async () => {
        const { data, error } = await api.rpc('game_session_gm_summary', {
          p_campaign: campaignId,
          p_number: number,
        });
        if (error) return { ok: false, error: errorOf(error) };
        if (data !== null && typeof data !== 'string') return UNKNOWN;
        return { ok: true, value: data };
      }),

    editSummary: (campaignId, number, texts) =>
      guarded<GameSession>(async () => {
        const { data, error } = await api.rpc('session_summary_edit', {
          p_campaign: campaignId,
          p_number: number,
          p_summary: texts.summary,
          p_summary_gm: texts.summaryGm,
        });
        if (error) return { ok: false, error: errorOf(error) };
        const read = readOrNull(sessionOf, data);
        return read ? { ok: true, value: read } : UNKNOWN;
      }),
  };
}

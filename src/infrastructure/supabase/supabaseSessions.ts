import {
  boolean,
  isObject,
  Mismatch,
  nullable,
  type Parser,
  readOrNull,
} from '../../application/character/schema';
import type {
  GameSession,
  SessionChange,
  SessionError,
  SessionGateway,
  SessionResult,
} from '../../application/table/SessionGateway';
import { SESSION_COLUMNS, sessionOf } from '../../application/table/sessions';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseSessionsApi = {
  rpc(fn: 'session_start' | 'session_end', args: { p_campaign: string }): Reply<unknown>;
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

/** What the database says while the migration of the sessions is not live: the table or the function is not there. */
const MISSING = ['PGRST202', 'PGRST205', '42P01'];

const UNKNOWN = { ok: false, error: 'unknown' } as const;

function errorOf(error: unknown): SessionError {
  if (error instanceof TypeError) return 'network';
  if (isObject(error) && MISSING.includes(String(error.code))) return 'not_ready';
  return isObject(error) && error.code === '42501' ? 'forbidden' : 'unknown';
}

/** Only the two fields are read: the server may say more in a later version. */
const changeOf: Parser<SessionChange> = (value) => {
  if (!isObject(value)) throw new Mismatch();
  return { changed: boolean(value.changed), session: nullable(sessionOf)(value.session) };
};

/** The sessions of a table over the database: read through the granted columns, changed through two functions that only its game master may call. */
export function createSupabaseSessions(api: SupabaseSessionsApi): SessionGateway {
  const guarded = async <T>(run: () => Promise<SessionResult<T>>): Promise<SessionResult<T>> => {
    try {
      return await run();
    } catch (error) {
      return { ok: false, error: errorOf(error) };
    }
  };

  const ask = (fn: 'session_start' | 'session_end', campaignId: string) =>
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
  };
}

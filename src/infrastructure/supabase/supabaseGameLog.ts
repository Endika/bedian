import {
  EVENT_COLUMNS,
  EVENT_PAGE_SIZE,
  type EventPage,
  gameEventFromRow,
  NEWER_LIMIT,
  type NewEvents,
  readRows,
} from '../../application/gamelog/GameEvent';
import type {
  GameLogError,
  GameLogGateway,
  GameLogResult,
} from '../../application/gamelog/GameLogGateway';
import { isObject } from '../../domain/shared/schema';
import { codesOf, mapFunctionError } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

type Rows = {
  eq(column: 'campaign_id', value: string): Ordered;
};

type Ordered = {
  lt(column: 'seq', value: number): Ordered;
  gt(column: 'seq', value: number): Ordered;
  order(column: 'seq', options: { ascending: boolean }): { limit(count: number): Reply<unknown> };
};

export type SupabaseGameLogApi = {
  functions: { invoke(name: 'table', options: { body: Record<string, unknown> }): Reply<unknown> };
  rpc(fn: ExportFunction): Reply<unknown>;
  /** Row level security decides what comes back: only the events the person may read. */
  from(table: 'game_events'): { select(columns: typeof EVENT_COLUMNS): Rows };
};

const CODES = codesOf<Exclude<GameLogError, 'not_ready'>>({
  invalid_request: true,
  not_member: true,
  forbidden: true,
  rate_limited: true,
  daily_limit: true,
  campaign_full: true,
});

type Failure = { ok: false; error: GameLogError };

const failure = async (error: unknown): Promise<Failure> => ({
  ok: false,
  error: await mapFunctionError(error, CODES),
});

const NOT_READY: Failure = { ok: false, error: 'not_ready' };

/** What the database says while the migration of the record is not live: the table or the function is not there. */
const MISSING = ['PGRST202', 'PGRST205', '42P01'];

const isMissing = (error: unknown): boolean =>
  isObject(error) && MISSING.includes(String(error.code));

type ExportFunction = 'export_game_events' | 'export_game_sessions' | 'export_character_wear';

const UNKNOWN: Failure = { ok: false, error: 'unknown' };

const isRows = (data: unknown): data is object[] =>
  Array.isArray(data) && data.every((row) => typeof row === 'object' && row !== null);

export function createSupabaseGameLog(api: SupabaseGameLogApi): GameLogGateway {
  const guarded = async <T>(run: () => Promise<GameLogResult<T> | Failure>) => {
    try {
      return await run();
    } catch (error) {
      return failure(error);
    }
  };

  const exportRows = (fn: ExportFunction) =>
    guarded<readonly object[]>(async () => {
      const { data, error } = await api.rpc(fn);
      // Before the migration is live there is nothing to give, and that is not a failure.
      if (isMissing(error)) return { ok: true as const, value: [] };
      if (error) return failure(error);
      return isRows(data) ? { ok: true as const, value: data } : UNKNOWN;
    });

  const page = (campaignId: string, before: number | null) =>
    guarded<EventPage>(async () => {
      const query = api.from('game_events').select(EVENT_COLUMNS).eq('campaign_id', campaignId);
      const { data, error } = await (before === null ? query : query.lt('seq', before))
        .order('seq', { ascending: false })
        .limit(EVENT_PAGE_SIZE);
      if (error) return isMissing(error) ? NOT_READY : failure(error);
      const read = readRows(data);
      if (read === null) return UNKNOWN;
      return {
        ok: true as const,
        value: {
          events: [...read.events].reverse(),
          older: read.count >= EVENT_PAGE_SIZE ? read.last : null,
          newest: read.first,
        },
      };
    });

  return {
    say: ({ campaignId, requestKey, style, text, tokenId }) =>
      guarded(async () => {
        const { data, error } = await api.functions.invoke('table', {
          body: { campaignId, requestKey, style, text, ...(tokenId ? { tokenId } : {}) },
        });
        if (error) return failure(error);
        const event = gameEventFromRow(data);
        return event ? { ok: true as const, value: event } : UNKNOWN;
      }),

    latest: (campaignId) => page(campaignId, null),

    older: (campaignId, before) => page(campaignId, before),

    newer: (campaignId, after) =>
      guarded<NewEvents>(async () => {
        const { data, error } = await api
          .from('game_events')
          .select(EVENT_COLUMNS)
          .eq('campaign_id', campaignId)
          .gt('seq', after)
          .order('seq', { ascending: true })
          .limit(NEWER_LIMIT);
        if (error) return isMissing(error) ? NOT_READY : failure(error);
        const read = readRows(data);
        if (read === null) return UNKNOWN;
        return { ok: true as const, value: { events: read.events, newest: read.last ?? after } };
      }),

    exportMine: () => exportRows('export_game_events'),

    exportSessions: () => exportRows('export_game_sessions'),

    exportWear: () => exportRows('export_character_wear'),
  };
}

import {
  FEEDBACK_KINDS,
  type FeedbackError,
  type FeedbackGateway,
  type FeedbackKind,
  type FeedbackResult,
} from '../../application/feedback/FeedbackGateway';
import type { Moment } from '../../application/feedback/moment';
import { fields, list, literal, nullable, reader, string } from '../../domain/shared/schema';
import { attempt, mapFeedbackError } from './errors';

type Reply = PromiseLike<{ data: unknown; error: unknown }>;

const COLUMNS = 'id, kind, message, created_at, settled_at, moment';
const MAX_ROWS = 200;

export type SupabaseFeedbackApi = {
  rpc(
    fn: 'send_feedback',
    args: { p_kind: FeedbackKind; p_message: string; p_moment: Moment | null },
  ): Reply;
  rpc(fn: 'settle_feedback', args: { p_id: string; p_settled: boolean }): Reply;
  rpc(fn: 'delete_feedback', args: { p_id: string }): Reply;
  rpc(fn: 'reads_feedback' | 'export_feedback'): Reply;
  /** Row level security: their own, or everything for a reader. */
  from(table: 'feedback'): {
    select(columns: typeof COLUMNS): {
      order(column: 'created_at', options: { ascending: false }): { limit(count: number): Reply };
    };
  };
};

const readRows = reader(
  list(
    fields({
      id: string,
      kind: literal(...FEEDBACK_KINDS),
      message: string,
      created_at: string,
      settled_at: nullable(string),
      moment: (value: unknown) => value,
    }),
  ),
);

const isRows = (data: unknown): data is object[] => Array.isArray(data);

const UNKNOWN = { ok: false, error: 'unknown' } as const;

/** The database answers whether it found it and let the person. */
const whetherDone = (data: unknown): FeedbackResult<null> =>
  data === true ? { ok: true, value: null } : UNKNOWN;

export function createSupabaseFeedback(api: SupabaseFeedbackApi): FeedbackGateway {
  const asked = <T>(
    ask: () => Reply,
    read: (data: unknown) => FeedbackResult<T>,
  ): Promise<FeedbackResult<T>> =>
    attempt<FeedbackResult<T>, FeedbackError>(async () => {
      const { data, error } = await ask();
      return error ? { ok: false, error: mapFeedbackError(error) } : read(data);
    }, mapFeedbackError);

  return {
    send: (kind, message, moment) =>
      asked(
        () => api.rpc('send_feedback', { p_kind: kind, p_message: message, p_moment: moment }),
        () => ({ ok: true, value: null }),
      ),
    isReader: () =>
      asked(
        () => api.rpc('reads_feedback'),
        (data) => ({ ok: true, value: data === true }),
      ),
    list: () =>
      asked(
        () =>
          api
            .from('feedback')
            .select(COLUMNS)
            .order('created_at', { ascending: false })
            .limit(MAX_ROWS),
        (data) => {
          const opinions = readRows(data);
          return opinions
            ? {
                ok: true,
                value: opinions.map(({ created_at, settled_at, ...opinion }) => ({
                  ...opinion,
                  createdAt: created_at,
                  settled: settled_at !== null,
                })),
              }
            : UNKNOWN;
        },
      ),
    settle: (id, settled) =>
      asked(() => api.rpc('settle_feedback', { p_id: id, p_settled: settled }), whetherDone),
    remove: (id) => asked(() => api.rpc('delete_feedback', { p_id: id }), whetherDone),
    exportMine: () =>
      asked(
        () => api.rpc('export_feedback'),
        (data) => (isRows(data) ? { ok: true, value: data } : UNKNOWN),
      ),
  };
}

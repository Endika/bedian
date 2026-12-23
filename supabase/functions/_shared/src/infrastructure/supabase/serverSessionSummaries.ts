// Generated from src/infrastructure/supabase/serverSessionSummaries.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SessionLine } from '../../application/ai/sessionTranscript.ts';
import { gameEventFromRow } from '../../application/gamelog/GameEvent.ts';
import { isObject } from '../../domain/shared/schema.ts';
import { isUuid } from '../../server/ids.ts';
import type {
  ClaimResult,
  FinishedState,
  NothingToDo,
  SummaryError,
  SummaryLines,
  SummaryReader,
  SummaryStore,
} from '../../server/session/ports.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/**
 * The slice of a service-role Supabase client that writes the summaries of the sessions. It bypasses row
 * level security, so it must only ever be built inside a server host, never in the browser bundle.
 */
export type ServerSessionApi = {
  rpc(
    fn: 'claim_session_summary',
    args: { p_campaign: string; p_number: number; p_lease_seconds: number; p_retry: boolean },
  ): Reply<unknown>;
  rpc(
    fn: 'session_summary_lines',
    args: { p_campaign: string; p_from: number; p_to: number; p_reader: SummaryReader },
  ): Reply<unknown>;
  rpc(
    fn: 'finish_session_summary',
    args: {
      p_campaign: string;
      p_number: number;
      p_lease: string;
      p_summary: string | null;
      p_summary_gm: string | null;
    },
  ): Reply<unknown>;
  rpc(
    fn: 'fail_session_summary',
    args: { p_campaign: string; p_number: number; p_lease: string; p_error: SummaryError },
  ): Reply<unknown>;
};

const failed = (): never => {
  throw new Error('session summary call failed');
};

async function read(reply: Reply<unknown>): Promise<unknown> {
  const { data, error } = await reply;
  return error ? failed() : data;
}

const NOTHING_TO_DO: ReadonlySet<unknown> = new Set<NothingToDo>([
  'busy',
  'by_hand',
  'settled',
  'open',
  'missing',
]);

function claimOf(value: unknown): ClaimResult {
  if (!isObject(value)) return failed();
  if (value.status === 'claimed') {
    if (
      !isUuid(value.lease_id) ||
      typeof value.from_seq !== 'number' ||
      typeof value.to_seq !== 'number'
    ) {
      return failed();
    }
    return {
      status: 'claimed',
      claim: { leaseId: value.lease_id, fromSeq: value.from_seq, toSeq: value.to_seq },
    };
  }
  return NOTHING_TO_DO.has(value.status) ? { status: value.status as NothingToDo } : failed();
}

const FINISHED: ReadonlySet<unknown> = new Set<FinishedState>(['ready', 'empty']);

export function createServerSessionSummaries(api: ServerSessionApi): SummaryStore {
  return {
    async claim(campaignId, number, leaseSeconds, retry) {
      return claimOf(
        await read(
          api.rpc('claim_session_summary', {
            p_campaign: campaignId,
            p_number: number,
            p_lease_seconds: leaseSeconds,
            p_retry: retry,
          }),
        ),
      );
    },

    async finish(campaignId, number, leaseId, texts) {
      const state = await read(
        api.rpc('finish_session_summary', {
          p_campaign: campaignId,
          p_number: number,
          p_lease: leaseId,
          p_summary: texts.summary,
          p_summary_gm: texts.summaryGm,
        }),
      );
      if (state === null) return null;
      return FINISHED.has(state) ? (state as FinishedState) : failed();
    },

    async fail(campaignId, number, leaseId, error) {
      const state = await read(
        api.rpc('fail_session_summary', {
          p_campaign: campaignId,
          p_number: number,
          p_lease: leaseId,
          p_error: error,
        }),
      );
      return state !== null;
    },
  };
}

/** The lines of a session as the model reads them: an unknown kind or a row this version cannot read is left out. */
export function createServerSessionLines(api: ServerSessionApi): SummaryLines<SessionLine> {
  return {
    async load(campaignId, fromSeq, toSeq, reader) {
      const rows = await read(
        api.rpc('session_summary_lines', {
          p_campaign: campaignId,
          p_from: fromSeq,
          p_to: toSeq,
          p_reader: reader,
        }),
      );
      if (!Array.isArray(rows)) return failed();
      return rows.flatMap((row) => {
        if (!isObject(row)) return [];
        const { author, author_runs_table: runsTable, ...columns } = row;
        const event = gameEventFromRow(columns);
        if (event === null) return [];
        return [
          {
            event,
            author: typeof author === 'string' ? author : null,
            runsTable: runsTable === true,
          },
        ];
      });
    },
  };
}

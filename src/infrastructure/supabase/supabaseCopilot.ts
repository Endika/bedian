import {
  type CopilotError,
  type CopilotGateway,
  type CopilotResult,
  NARRATIONS_LIMIT,
} from '../../application/ai/CopilotGateway';
import { toolReports } from '../../application/ai/gmAnswers';
import {
  narrationFromRow,
  type PublishedNarration,
  proposalFromRow,
} from '../../application/ai/proposals';
import {
  integer,
  literal,
  Mismatch,
  type Parser,
  readOrNull,
  shape,
  string,
} from '../../application/character/schema';
import { APPROVE_ACTION } from '../../domain/campaign/proposal/proposalRequest';
import { mapFunctionFailure } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseCopilotApi = {
  functions: { invoke(name: 'gm', options: { body: object }): Reply<unknown> };
  rpc(fn: 'discard_gm_proposal', args: { p_id: string }): Reply<boolean>;
  rpc(fn: 'gm_proposal_waiting', args: { p_campaign: string }): Reply<boolean>;
  rpc(fn: 'export_gm_proposals' | 'export_table_narrations'): Reply<unknown>;
  /** Row level security decides what comes back: proposals only to a gm, narrations to the table. */
  from(table: 'gm_proposals'): {
    select(columns: '*'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): { eq(column: 'status', value: 'pending'): { maybeSingle(): Reply<unknown> } };
    };
  };
  from(table: 'table_narrations'): {
    select(columns: '*'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        order(
          column: 'created_at',
          options: { ascending: false },
        ): {
          limit(count: number): Reply<unknown>;
        };
      };
    };
  };
};

const CODES = [
  'invalid_request',
  'not_found',
  'human_gm',
  'out_of_budget',
  'unavailable',
  'invalid_reply',
  'timeout',
  'bridge_down',
] as const satisfies readonly CopilotError[];

const isRows = (data: unknown): data is object[] =>
  Array.isArray(data) && data.every((row) => typeof row === 'object' && row !== null);

const yes: Parser<true> = (value) => {
  if (value !== true) throw new Mismatch();
  return value;
};

const proposed = shape({
  actor: literal('ia'),
  proposed: yes,
  proposalId: string,
  steps: integer,
  stop: string,
});

const approved = shape({ tools: toolReports });

const UNKNOWN = { ok: false, error: 'unknown' } as const;

export function createSupabaseCopilot(api: SupabaseCopilotApi): CopilotGateway {
  const guarded = async <T>(run: () => Promise<CopilotResult<T>>): Promise<CopilotResult<T>> => {
    try {
      return await run();
    } catch (error) {
      return { ok: false, ...(await mapFunctionFailure(error, CODES)) };
    }
  };

  const failed = async (error: unknown): Promise<CopilotResult<never>> => ({
    ok: false,
    ...(await mapFunctionFailure(error, CODES)),
  });

  return {
    ask: ({ campaignId, boardId, input }) =>
      guarded(async () => {
        const body = input === undefined ? { campaignId, boardId } : { campaignId, boardId, input };
        const { data, error } = await api.functions.invoke('gm', { body });
        if (error) return failed(error);
        const answer = readOrNull(proposed, data);
        return answer ? { ok: true, value: { proposalId: answer.proposalId } } : UNKNOWN;
      }),

    pending: (campaignId) =>
      guarded(async () => {
        const { data, error } = await api
          .from('gm_proposals')
          .select('*')
          .eq('campaign_id', campaignId)
          .eq('status', 'pending')
          .maybeSingle();
        if (error) return failed(error);
        if (data === null) return { ok: true, value: null };
        const proposal = proposalFromRow(data);
        return proposal ? { ok: true, value: proposal } : UNKNOWN;
      }),

    approve: ({ campaignId, proposalId, texts }) =>
      guarded(async () => {
        const body = {
          action: APPROVE_ACTION,
          campaignId,
          proposalId,
          ...(texts === undefined ? {} : { texts }),
        };
        const { data, error } = await api.functions.invoke('gm', { body });
        if (error) return failed(error);
        const answer = readOrNull(approved, data);
        return answer ? { ok: true, value: answer.tools } : UNKNOWN;
      }),

    discard: (proposalId) =>
      guarded(async () => {
        const { data, error } = await api.rpc('discard_gm_proposal', { p_id: proposalId });
        if (error) return failed(error);
        return data === true ? { ok: true, value: null } : { ok: false, error: 'not_found' };
      }),

    waiting: (campaignId) =>
      guarded(async () => {
        const { data, error } = await api.rpc('gm_proposal_waiting', { p_campaign: campaignId });
        if (error) return failed(error);
        return typeof data === 'boolean' ? { ok: true, value: data } : UNKNOWN;
      }),

    exportMine: () =>
      guarded(async () => {
        const proposals = await api.rpc('export_gm_proposals');
        if (proposals.error) return failed(proposals.error);
        const narrations = await api.rpc('export_table_narrations');
        if (narrations.error) return failed(narrations.error);
        return isRows(proposals.data) && isRows(narrations.data)
          ? { ok: true, value: { proposals: proposals.data, narrations: narrations.data } }
          : UNKNOWN;
      }),

    narrations: (campaignId) =>
      guarded(async () => {
        const { data, error } = await api
          .from('table_narrations')
          .select('*')
          .eq('campaign_id', campaignId)
          .order('created_at', { ascending: false })
          .limit(NARRATIONS_LIMIT);
        if (error) return failed(error);
        if (!Array.isArray(data)) return UNKNOWN;
        const rows = data.map(narrationFromRow);
        return rows.every((row): row is PublishedNarration => row !== null)
          ? { ok: true, value: rows }
          : UNKNOWN;
      }),
  };
}

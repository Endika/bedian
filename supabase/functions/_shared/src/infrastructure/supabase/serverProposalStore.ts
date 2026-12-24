// Generated from src/infrastructure/supabase/serverProposalStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { PROPOSAL_COLUMNS, proposalFromRow } from '../../application/ai/proposals.ts';
import type { ProposalStore } from '../../server/ai/proposalPorts.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/**
 * The slice of a service-role Supabase client that keeps the proposals of the copilot. It bypasses
 * row level security, so it must only ever be built inside a server host, never in the browser bundle.
 */
export type ServerProposalApi = {
  from(table: 'gm_proposals'): {
    select(columns: typeof PROPOSAL_COLUMNS): {
      eq(
        column: 'id',
        value: string,
      ): {
        eq(
          column: 'campaign_id',
          value: string,
        ): { eq(column: 'status', value: 'pending'): { maybeSingle(): Reply<unknown> } };
      };
    };
  };
  rpc(
    fn: 'create_gm_proposal',
    args: {
      p_campaign: string;
      p_board: string;
      p_user: string;
      p_input: string | null;
      p_blocks: unknown;
      p_calls: unknown;
      p_names: unknown;
    },
  ): Reply<string>;
  rpc(
    fn: 'approve_gm_proposal',
    args: { p_id: string; p_user: string; p_blocks: unknown; p_edited: boolean },
  ): Reply<boolean>;
};

export function createServerProposalStore(api: ServerProposalApi): ProposalStore {
  return {
    async create({ campaignId, boardId, requestedBy, input, blocks, calls, names }) {
      const { data, error } = await api.rpc('create_gm_proposal', {
        p_campaign: campaignId,
        p_board: boardId,
        p_user: requestedBy,
        p_input: input,
        p_blocks: blocks,
        p_calls: calls,
        p_names: names,
      });
      return error || typeof data !== 'string' ? { ok: false } : { ok: true, id: data };
    },

    async loadPending(id, campaignId) {
      const { data, error } = await api
        .from('gm_proposals')
        .select(PROPOSAL_COLUMNS)
        .eq('id', id)
        .eq('campaign_id', campaignId)
        .eq('status', 'pending')
        .maybeSingle();
      if (error) throw new Error('proposal lookup failed');
      const proposal = proposalFromRow(data);
      if (!proposal) return null;
      const { createdAt: _createdAt, input: _input, names: _names, ...rest } = proposal;
      return rest;
    },

    async approve(id, userId, blocks, edited) {
      const { data, error } = await api.rpc('approve_gm_proposal', {
        p_id: id,
        p_user: userId,
        p_blocks: blocks,
        p_edited: edited,
      });
      if (error) throw new Error('proposal approval failed');
      return data === true;
    },
  };
}

// Generated from src/infrastructure/supabase/serverAiLedger.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AiLedgerStore, NewAiCall, SpendReserver } from '../../server/ai/ports.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/**
 * The slice of a service-role Supabase client the `gm` function uses for the ledger. It bypasses row
 * level security, so it must only ever be built inside an Edge Function, never in the browser bundle.
 */
export type ServerAiLedgerApi = {
  from(table: 'ai_calls'): {
    insert(row: {
      user_id: string;
      campaign_id: string | null;
      role: string;
      model: string;
      input_tokens: number;
      output_tokens: number;
      cache_read_tokens: number;
      cache_write_tokens: number;
      cost_microusd: number;
      duration_ms: number;
    }): Reply<null>;
  };
  rpc(
    fn: 'ai_spent',
    args: { p_user: string | null; p_from: string; p_to: string },
  ): Reply<number | string>;
};

function isMicrousd(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

export function createServerAiLedger(api: ServerAiLedgerApi): AiLedgerStore {
  return {
    async spent(userId, from, to) {
      const { data, error } = await api.rpc('ai_spent', {
        p_user: userId,
        p_from: from.toISOString(),
        p_to: to.toISOString(),
      });
      // PostgREST may send a bigint as a string
      const microusd = typeof data === 'string' ? Number(data) : data;
      if (error || !isMicrousd(microusd)) {
        return { ok: false, error: 'unavailable' };
      }
      return { ok: true, microusd };
    },

    async insert(call: NewAiCall) {
      const { error } = await api.from('ai_calls').insert({
        user_id: call.userId,
        campaign_id: call.campaignId,
        role: call.role,
        model: call.model,
        input_tokens: call.inputTokens,
        output_tokens: call.outputTokens,
        cache_read_tokens: call.cacheReadTokens,
        cache_write_tokens: call.cacheWriteTokens,
        cost_microusd: call.costMicrousd,
        duration_ms: call.durationMs,
      });
      return error ? { ok: false, error: 'unavailable' } : { ok: true };
    },
  };
}

/** The slice of a service-role Supabase client that books spend; like the ledger's, never for a browser. */
export type ServerSpendApi = {
  rpc(
    fn: 'ai_reserve',
    args: {
      p_user: string;
      p_campaign: string | null;
      p_estimate: number;
      p_daily_cap: number;
      p_monthly_cap: number;
    },
  ): Reply<unknown>;
  rpc(
    fn: 'ai_settle',
    args: {
      p_id: string;
      p_user: string;
      p_model: string;
      p_input_tokens: number;
      p_output_tokens: number;
      p_cache_read_tokens: number;
      p_cache_write_tokens: number;
      p_cost_microusd: number;
      p_duration_ms: number;
    },
  ): Reply<boolean>;
};

const unavailable = { ok: false, error: 'unavailable' } as const;

export function createServerSpendReserver(api: ServerSpendApi): SpendReserver {
  return {
    async reserve({ userId, campaignId, estimateMicrousd, limits }) {
      const { data, error } = await api.rpc('ai_reserve', {
        p_user: userId,
        p_campaign: campaignId,
        p_estimate: estimateMicrousd,
        p_daily_cap: limits.dailyPerPersonMicrousd,
        p_monthly_cap: limits.monthlyTotalMicrousd,
      });
      if (error || typeof data !== 'object' || data === null) return unavailable;
      const { id, refused } = data as { id?: unknown; refused?: unknown };
      if (typeof id === 'string') return { ok: true, id };
      if (refused === 'daily' || refused === 'monthly') {
        return { ok: false, error: 'out_of_budget', scope: refused };
      }
      return unavailable;
    },

    async settle(id, call) {
      const { data, error } = await api.rpc('ai_settle', {
        p_id: id,
        p_user: call.userId,
        p_model: call.model,
        p_input_tokens: call.inputTokens,
        p_output_tokens: call.outputTokens,
        p_cache_read_tokens: call.cacheReadTokens,
        p_cache_write_tokens: call.cacheWriteTokens,
        p_cost_microusd: call.costMicrousd,
        p_duration_ms: call.durationMs,
      });
      return error || data !== true ? unavailable : { ok: true };
    },
  };
}

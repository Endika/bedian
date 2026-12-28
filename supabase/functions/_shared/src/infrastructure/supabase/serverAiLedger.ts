// Generated from src/infrastructure/supabase/serverAiLedger.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isObject } from '../../domain/shared/schema.ts';
import type { SpentReader } from '../../server/ai/allowanceHandler.ts';
import type { SpendReserver } from '../../server/ai/ports.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

/** Never for a browser. */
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
      p_role: string;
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
      if (error || !isObject(data)) return unavailable;
      const { id, refused } = data;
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
        p_role: call.role,
      });
      return error || data !== true ? unavailable : { ok: true };
    },
  };
}

export type ServerSpentApi = {
  rpc(fn: 'ai_spent', args: { p_user: string | null; p_from: string; p_to: string }): Reply<number>;
};

export function createServerSpentReader(api: ServerSpentApi): SpentReader {
  return {
    async between(userId, from, to) {
      const { data, error } = await api.rpc('ai_spent', {
        p_user: userId,
        p_from: from.toISOString(),
        p_to: to.toISOString(),
      });
      return error ? null : data;
    },
  };
}

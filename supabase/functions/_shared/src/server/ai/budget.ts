// Generated from src/server/ai/budget.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { costOf, PRICES, type PriceTable, type TokenUsage } from '../../domain/ai/CostLedger.ts';
import type { AiLedgerStore, AiRole, Clock } from './ports.ts';

export type BudgetLimits = {
  dailyPerPersonMicrousd: number;
  monthlyTotalMicrousd: number;
};

/** Proposed figures, 2 USD a day per person and 10 USD a month overall; still to be confirmed. */
export const DEFAULT_LIMITS: BudgetLimits = {
  dailyPerPersonMicrousd: 2_000_000,
  monthlyTotalMicrousd: 10_000_000,
};

export type BudgetDeps = { store: AiLedgerStore; clock: Clock; limits: BudgetLimits };

export type BudgetResult =
  | { ok: true }
  | { ok: false; error: 'out_of_budget'; scope: 'daily' | 'monthly' }
  | { ok: false; error: 'unavailable' };

/** The UTC day of `at` as `[start, end)`: midnight UTC belongs to the new day. */
export function utcDay(at: Date): { from: Date; to: Date } {
  const y = at.getUTCFullYear();
  const m = at.getUTCMonth();
  const d = at.getUTCDate();
  return { from: new Date(Date.UTC(y, m, d)), to: new Date(Date.UTC(y, m, d + 1)) };
}

/** The UTC month of `at` as `[start, end)`. */
export function utcMonth(at: Date): { from: Date; to: Date } {
  const y = at.getUTCFullYear();
  const m = at.getUTCMonth();
  return { from: new Date(Date.UTC(y, m, 1)), to: new Date(Date.UTC(y, m + 1, 1)) };
}

/**
 * Whether a person may make a call that is expected to cost `estimateMicrousd`. What was already spent
 * today (UTC) by the person plus the estimate must be at most the daily cap, and the same for the month
 * of everybody against the monthly cap: being exactly at a cap is allowed, one micro-USD over is not.
 * When the spend cannot be read the answer is `unavailable`: no model is called blind.
 */
export async function checkBudget(
  deps: BudgetDeps,
  userId: string,
  estimateMicrousd: number,
): Promise<BudgetResult> {
  if (!Number.isSafeInteger(estimateMicrousd) || estimateMicrousd < 0) {
    throw new RangeError('the estimate must be a non-negative integer of micro-USD');
  }
  const now = deps.clock.now();
  const day = utcDay(now);
  const today = await deps.store.spent(userId, day.from, day.to);
  if (!today.ok) return today;
  if (today.microusd + estimateMicrousd > deps.limits.dailyPerPersonMicrousd) {
    return { ok: false, error: 'out_of_budget', scope: 'daily' };
  }
  const month = utcMonth(now);
  const overall = await deps.store.spent(null, month.from, month.to);
  if (!overall.ok) return overall;
  if (overall.microusd + estimateMicrousd > deps.limits.monthlyTotalMicrousd) {
    return { ok: false, error: 'out_of_budget', scope: 'monthly' };
  }
  return { ok: true };
}

export type CallRecord = {
  userId: string;
  campaignId: string | null;
  role: AiRole;
  model: string;
  usage: TokenUsage;
  durationMs: number;
};

export type RecordResult =
  | { ok: true; costMicrousd: number }
  | { ok: false; error: 'unknown_model' | 'invalid_usage' | 'unavailable' };

/**
 * Records a call that already happened, priced by its model. A failure is returned, never swallowed:
 * the model was called and paid for, so the caller must log it and may still show the reply, but the
 * spend is missing from the caps until it is recorded.
 */
export async function recordCall(
  store: AiLedgerStore,
  call: CallRecord,
  prices: PriceTable = PRICES,
): Promise<RecordResult> {
  const cost = costOf(call.usage, call.model, prices);
  if (!cost.ok) return cost;
  const stored = await store.insert({
    userId: call.userId,
    campaignId: call.campaignId,
    role: call.role,
    model: call.model,
    ...call.usage,
    costMicrousd: cost.microusd,
    durationMs: call.durationMs,
  });
  return stored.ok ? { ok: true, costMicrousd: cost.microusd } : stored;
}

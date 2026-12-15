// Generated from src/server/ai/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TokenUsage } from '../../domain/ai/CostLedger.ts';

export type AiRole = 'gm' | 'companion' | 'tool';

/** A call to record: numbers and ids only, never the prompt or the reply. */
export type NewAiCall = TokenUsage & {
  userId: string;
  campaignId: string | null;
  role: AiRole;
  model: string;
  costMicrousd: number;
  durationMs: number;
};

export type SpentResult = { ok: true; microusd: number } | { ok: false; error: 'unavailable' };
export type StoreWriteResult = { ok: true } | { ok: false; error: 'unavailable' };

export type AiLedgerStore = {
  /** What was spent from `from` (included) to `to` (excluded); by everybody when `userId` is null. */
  spent(userId: string | null, from: Date, to: Date): Promise<SpentResult>;
  insert(call: NewAiCall): Promise<StoreWriteResult>;
};

export type ReserveResult =
  | { ok: true; id: string }
  | { ok: false; error: 'out_of_budget'; scope: 'daily' | 'monthly' }
  | { ok: false; error: 'unavailable' };

/**
 * Spend that is checked and booked in one step. A reservation counts toward the caps from the moment
 * it is granted, so calls made at the same time cannot each pass a cap that together they would break.
 * It is settled with the real usage once the call is over, and kept at its estimate if it never is.
 */
export type SpendReserver = {
  /** Books `estimateMicrousd` for a call of the person if the daily cap of the person and the monthly cap of all allow it. */
  reserve(request: {
    userId: string;
    campaignId: string | null;
    estimateMicrousd: number;
    limits: { dailyPerPersonMicrousd: number; monthlyTotalMicrousd: number };
  }): Promise<ReserveResult>;
  /** Replaces the estimate of a reservation with what the call really used. */
  settle(id: string, call: NewAiCall): Promise<StoreWriteResult>;
};

export type Clock = { now(): Date };

// Generated from src/server/ai/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TokenUsage } from '../../domain/ai/CostLedger.ts';

export type AiRole = 'gm' | 'companion' | 'tool';

/** Numbers and ids only, never the prompt or the reply. */
export type NewAiCall = TokenUsage & {
  userId: string;
  campaignId: string | null;
  role: AiRole;
  model: string;
  costMicrousd: number;
  durationMs: number;
};

export type StoreWriteResult = { ok: true } | { ok: false; error: 'unavailable' };

export type ReserveResult =
  | { ok: true; id: string }
  | { ok: false; error: 'out_of_budget'; scope: 'daily' | 'monthly' }
  | { ok: false; error: 'unavailable' };

/** Counts toward the caps once granted, so simultaneous calls cannot break one. */
export type SpendReserver = {
  /** Books only if the person's daily cap and the monthly cap of all allow it. */
  reserve(request: {
    userId: string;
    campaignId: string | null;
    estimateMicrousd: number;
    limits: { dailyPerPersonMicrousd: number; monthlyTotalMicrousd: number };
  }): Promise<ReserveResult>;
  settle(id: string, call: NewAiCall): Promise<StoreWriteResult>;
};

export type Clock = { now(): Date };

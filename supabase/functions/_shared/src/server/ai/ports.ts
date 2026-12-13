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

export type Clock = { now(): Date };

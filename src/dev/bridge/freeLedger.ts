import type { AiLedgerStore } from '../../server/ai/ports';

/** A ledger for models that cost nothing: it records no call and reports no spend. */
export function createFreeLedger(): AiLedgerStore {
  return {
    spent: async () => ({ ok: true, microusd: 0 }),
    insert: async () => ({ ok: true }),
  };
}

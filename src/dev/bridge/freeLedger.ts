import type { AiLedgerStore, SpendReserver } from '../../server/ai/ports';

/** A ledger for models that cost nothing: it records no call and reports no spend. */
export function createFreeLedger(): AiLedgerStore {
  return {
    spent: async () => ({ ok: true, microusd: 0 }),
    insert: async () => ({ ok: true }),
  };
}

/** The same for reservations: every one is granted, and nothing is kept. */
export function createFreeReserver(): SpendReserver {
  return {
    reserve: async () => ({ ok: true, id: 'free' }),
    settle: async () => ({ ok: true }),
  };
}

import type { SpendReserver } from '../../server/ai/ports';

/** The same for reservations: every one is granted, and nothing is kept. */
export function createFreeReserver(): SpendReserver {
  return {
    reserve: async () => ({ ok: true, id: 'free' }),
    settle: async () => ({ ok: true }),
  };
}

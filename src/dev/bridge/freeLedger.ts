import type { SpendReserver } from '../../server/ai/ports';

export function createFreeReserver(): SpendReserver {
  return {
    reserve: async () => ({ ok: true, id: 'free' }),
    settle: async () => ({ ok: true }),
  };
}

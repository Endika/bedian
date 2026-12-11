import type { DiceGateway } from '../../src/application/dice/DiceGateway';
import { rollMessageFromRow } from '../../src/application/dice/RollMessage';
import type { Rng } from '../../src/domain/shared/Rng';
import { createRollHandler } from '../../src/server/dice/rollHandler';
import { createFakeRollStore, type FakeRollStore } from './fakeRollStore';

export type FakeDiceStore = {
  /** The gateway as one person sees it: the same handler the function runs, over an in-memory store. */
  as(userId: string): DiceGateway;
  rolls: FakeRollStore;
};

type Options = { rng?: Rng; perMinute?: number; perCampaign?: number };

const countingRng = (): Rng => {
  let n = 0;
  return {
    nextInt(min, max) {
      n += 1;
      return min + (n % (max - min + 1));
    },
  };
};

export function createFakeDiceStore(options: Options = {}): FakeDiceStore {
  const rolls = createFakeRollStore(options);
  const handle = createRollHandler({
    store: rolls,
    membership: rolls,
    rng: options.rng ?? countingRng(),
  });
  return {
    rolls,
    as: (userId) => ({
      async roll(request) {
        const reply = await handle(userId, request);
        if (!reply.ok) {
          return { ok: false, error: reply.error === 'unavailable' ? 'unknown' : reply.error };
        }
        const message = rollMessageFromRow(reply.roll);
        return message ? { ok: true, value: message } : { ok: false, error: 'unknown' };
      },
      async exportMine() {
        const mine = rolls.rows.filter((row) => row.actor_id === userId);
        return {
          ok: true,
          value: mine.flatMap((row) => rollMessageFromRow(row) ?? []),
        };
      },
    }),
  };
}

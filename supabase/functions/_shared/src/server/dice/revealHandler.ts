// Generated from src/server/dice/revealHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RevealStore, RollEvents } from './ports.ts';
import type { RollReply } from './rollHandler.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** All refusals answer `forbidden`, so they tell nothing about the roll. */
export function createRevealHandler({ store, events }: { store: RevealStore; events: RollEvents }) {
  return async (userId: string, body: unknown): Promise<RollReply> => {
    const rollId =
      typeof body === 'object' && body !== null
        ? (body as Record<string, unknown>).rollId
        : undefined;
    if (typeof rollId !== 'string' || !UUID.test(rollId)) {
      return { ok: false, error: 'invalid_request' };
    }
    const revealed = await store.reveal(rollId.toLowerCase(), userId);
    if (!revealed.ok) return revealed;
    await events.revealed(revealed.roll, userId);
    return { ok: true, roll: revealed.roll };
  };
}

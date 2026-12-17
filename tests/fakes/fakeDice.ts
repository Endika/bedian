import type { DiceError, DiceGateway } from '../../src/application/dice/DiceGateway';
import { rollMessageFromRow, rollSecretFromRow } from '../../src/application/dice/RollMessage';
import { webCryptoSha256 } from '../../src/application/dice/verifyCommitment';
import type { Rng } from '../../src/domain/shared/Rng';
import { createRevealHandler } from '../../src/server/dice/revealHandler';
import { createRollHandler } from '../../src/server/dice/rollHandler';
import { noRollEvents } from '../fakes/rollEvents';
import { createFakeRollStore, type FakeRollStore } from './fakeRollStore';

export type FakeDiceStore = {
  /** The gateway as one person sees it: the same handlers the function runs, over an in-memory store. */
  as(userId: string): DiceGateway;
  rolls: FakeRollStore;
  /** What a person chose for their dice, as `profiles.die_color` would hold it. */
  setDieColor(userId: string, color: string | null): void;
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

const UNKNOWN = { ok: false, error: 'unknown' } as const;

export function createFakeDiceStore(options: Options = {}): FakeDiceStore {
  const rolls = createFakeRollStore(options);
  let ids = 0;
  const nextId = () => {
    ids += 1;
    return `10000000-0000-4000-8000-${String(ids).padStart(12, '0')}`;
  };
  const handle = createRollHandler({
    store: rolls,
    membership: rolls,
    settings: rolls,
    events: noRollEvents,
    rng: options.rng ?? countingRng(),
    sha256: webCryptoSha256,
    newId: nextId,
  });
  const handleReveal = createRevealHandler({ store: rolls, events: noRollEvents });
  const toError = (error: string): { ok: false; error: DiceError } => ({
    ok: false,
    error: error === 'unavailable' ? 'unknown' : (error as DiceError),
  });

  const colors = new Map<string, string>();
  return {
    rolls,
    setDieColor: (userId, color) =>
      void (color === null ? colors.delete(userId) : colors.set(userId, color)),
    as: (userId) => {
      const answer = (reply: Awaited<ReturnType<typeof handle>>) => {
        if (!reply.ok) return toError(reply.error);
        const message = rollMessageFromRow(reply.roll);
        return message ? { ok: true as const, value: message } : UNKNOWN;
      };
      return {
        roll: async (request) => {
          // The adapter names the source when there are faces; the fake does the same.
          const body = request.faces ? { ...request, source: 'physical' } : request;
          return answer(await handle(userId, body));
        },
        reveal: async (rollId) => answer(await handleReveal(userId, { action: 'reveal', rollId })),
        async readSecret(rollId) {
          const roll = rolls.rows.find((row) => row.id === rollId);
          const secret = rolls.secrets.find((item) => item.roll_id === rollId);
          if (!roll || !secret) return { ok: true, value: null };
          // What row level security lets through: a gm reads gm rolls, the roller reads their own self rolls.
          const mayRead =
            roll.visibility === 'gm'
              ? (await rolls.roleOf(roll.campaign_id, userId)) === 'gm'
              : roll.visibility === 'self' && roll.actor_id === userId;
          const read = mayRead ? rollSecretFromRow({ ...secret, created_at: 'now' }) : null;
          return mayRead && !read ? UNKNOWN : { ok: true, value: read };
        },
        async listTable(campaignId) {
          // What row level security lets through: the rows of the tables the person sits at.
          if ((await rolls.roleOf(campaignId, userId)) === null) return { ok: true, value: [] };
          const here = rolls.rows.filter((row) => row.campaign_id === campaignId);
          const newest = [...here].reverse().flatMap((row) => rollMessageFromRow(row) ?? []);
          return { ok: true, value: newest };
        },
        async tableDieColors(campaignId) {
          // What table_die_colors lets through: only members of the table read it.
          if ((await rolls.roleOf(campaignId, userId)) === null) return { ok: true, value: {} };
          const seated = await Promise.all(
            [...colors].map(async (entry) =>
              (await rolls.roleOf(campaignId, entry[0])) ? [entry] : [],
            ),
          );
          return { ok: true, value: Object.fromEntries(seated.flat()) };
        },
        async exportMine() {
          const mine = rolls.rows.filter((row) => row.actor_id === userId);
          return { ok: true, value: mine.flatMap((row) => rollMessageFromRow(row) ?? []) };
        },
        async exportSecretsMine() {
          const mine = new Set(
            rolls.rows.filter((row) => row.actor_id === userId).map((row) => row.id),
          );
          const own = rolls.secrets.filter((secret) => mine.has(secret.roll_id));
          return {
            ok: true,
            value: own.flatMap(
              (secret) => rollSecretFromRow({ ...secret, created_at: 'now' }) ?? [],
            ),
          };
        },
      };
    },
  };
}

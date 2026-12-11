import { describe, expect, test } from 'vitest';
import type { DiceGateway } from '../../../src/application/dice/DiceGateway';

export type DiceFactory = () => {
  as(userId: string): DiceGateway;
  /** Makes the person a member of a campaign that exists. */
  join(campaignId: string, userId: string): void;
};

const CAMPAIGN = 'a0000000-0000-4000-8000-000000000001';
const KEY = 'b0000000-0000-4000-8000-000000000002';
const ANA = 'ana';
const BEN = 'ben';

const request = (extra: object = {}) => ({
  campaignId: CAMPAIGN,
  spec: '2d6+1',
  purpose: 'Daño',
  requestKey: KEY,
  ...extra,
});

/** What every `DiceGateway` must do, whether the dice are rolled by the fake or by a real function. */
export function describeDiceGateway(name: string, makeStore: DiceFactory): void {
  describe(`${name} as dice gateway`, () => {
    test('a member rolls and gets the message with the dice, the total and a seed', async () => {
      const store = makeStore();
      store.join(CAMPAIGN, ANA);
      const reply = await store.as(ANA).roll(request());
      expect(reply.ok).toBe(true);
      if (!reply.ok) return;
      const message = reply.value;
      expect(message.dice).toHaveLength(2);
      expect(message.dice.every((die) => die.sides === 6 && die.value >= 1 && die.value <= 6)).toBe(
        true,
      );
      expect(message.total).toBe(message.dice.reduce((sum, die) => sum + die.value, 0) + 1);
      expect([message.actorId, message.campaignId, message.spec, message.purpose]).toStrictEqual([
        ANA,
        CAMPAIGN,
        '2d6+1',
        'Daño',
      ]);
      expect(message.animSeed).toBeGreaterThanOrEqual(0);
      expect(message.animSeed).toBeLessThanOrEqual(4294967295);
    });

    test('the same request key gives the same roll, a new one gives another', async () => {
      const store = makeStore();
      store.join(CAMPAIGN, ANA);
      const ana = store.as(ANA);
      const first = await ana.roll(request());
      expect(await ana.roll(request())).toStrictEqual(first);
      const exported = await ana.exportMine();
      expect(exported.ok && exported.value).toHaveLength(1);
      const next = await ana.roll(request({ requestKey: 'b0000000-0000-4000-8000-000000000003' }));
      expect(next.ok && first.ok && next.value.id !== first.value.id).toBe(true);
    });

    test('someone outside the campaign cannot roll in it', async () => {
      const store = makeStore();
      store.join(CAMPAIGN, ANA);
      expect(await store.as(BEN).roll(request())).toStrictEqual({ ok: false, error: 'not_member' });
    });

    test('a request key already used by someone else is a conflict', async () => {
      const store = makeStore();
      store.join(CAMPAIGN, ANA);
      store.join(CAMPAIGN, BEN);
      await store.as(ANA).roll(request());
      expect(await store.as(BEN).roll(request())).toStrictEqual({ ok: false, error: 'conflict' });
    });

    test('notation the domain refuses is an invalid spec', async () => {
      const store = makeStore();
      store.join(CAMPAIGN, ANA);
      for (const spec of ['0d6', '1d1', '1000000d1000000', '2d6+']) {
        expect(await store.as(ANA).roll(request({ spec }))).toStrictEqual({
          ok: false,
          error: 'invalid_spec',
        });
      }
    });

    test('a request that is not well formed is an invalid request', async () => {
      const store = makeStore();
      store.join(CAMPAIGN, ANA);
      expect(await store.as(ANA).roll(request({ requestKey: 'nope' }))).toStrictEqual({
        ok: false,
        error: 'invalid_request',
      });
    });

    test('the export holds the rolls of the person and nobody else’s', async () => {
      const store = makeStore();
      store.join(CAMPAIGN, ANA);
      store.join(CAMPAIGN, BEN);
      await store.as(ANA).roll(request());
      await store.as(BEN).roll(request({ requestKey: 'b0000000-0000-4000-8000-000000000004' }));
      const exported = await store.as(ANA).exportMine();
      expect(exported.ok && exported.value.map((message) => message.actorId)).toStrictEqual([ANA]);
      expect(await store.as('carol').exportMine()).toStrictEqual({ ok: true, value: [] });
    });
  });
}

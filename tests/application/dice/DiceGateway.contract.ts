import { describe, expect, test } from 'vitest';
import type { DiceGateway } from '../../../src/application/dice/DiceGateway';

export type DiceFactory = () => {
  as(userId: string): DiceGateway;
  /** Makes the person a member of a campaign that exists. */
  join(campaignId: string, userId: string, role?: 'gm' | 'player'): void;
};

const CAMPAIGN = 'a0000000-0000-4000-8000-000000000001';
const KEY = 'b0000000-0000-4000-8000-000000000002';
const ANA = 'ana';
const BEN = 'ben';
const GM = 'gina';
const GM2 = 'gus';

const request = (extra: object = {}) => ({
  campaignId: CAMPAIGN,
  spec: '2d6+1',
  purpose: 'Daño',
  requestKey: KEY,
  visibility: 'public' as const,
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
      const result = message.result;
      expect(result?.dice).toHaveLength(2);
      expect(result?.dice.every((die) => die.sides === 6 && die.value >= 1 && die.value <= 6)).toBe(
        true,
      );
      expect(result?.total).toBe((result?.dice.reduce((sum, die) => sum + die.value, 0) ?? 0) + 1);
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

    describe('hidden rolls', () => {
      const KEY2 = 'b0000000-0000-4000-8000-000000000005';
      const hidden = (visibility: 'gm' | 'self', extra: object = {}) =>
        request({ visibility, requestKey: KEY2, ...extra });

      function table() {
        const store = makeStore();
        store.join(CAMPAIGN, GM, 'gm');
        store.join(CAMPAIGN, GM2, 'gm');
        store.join(CAMPAIGN, ANA, 'player');
        store.join(CAMPAIGN, BEN, 'player');
        return store;
      }

      test('a gm rolls for the gm and the roll comes back sealed', async () => {
        const reply = await table().as(GM).roll(hidden('gm'));
        expect(reply.ok && reply.value).toMatchObject({
          visibility: 'gm',
          result: null,
          salt: null,
          actorId: GM,
        });
        expect(reply.ok && reply.value.commitment).toMatch(/^[0-9a-f]{64}$/);
      });

      test('a player cannot roll for the gm, and a stranger is not a member', async () => {
        const store = table();
        expect(await store.as(ANA).roll(hidden('gm'))).toStrictEqual({
          ok: false,
          error: 'forbidden',
        });
        expect(await store.as('carol').roll(hidden('gm'))).toStrictEqual({
          ok: false,
          error: 'not_member',
        });
      });

      test('any member rolls for themself, and only they read the secret', async () => {
        const store = table();
        const reply = await store.as(ANA).roll(hidden('self'));
        expect(reply.ok && reply.value.result).toBeNull();
        const id = reply.ok ? reply.value.id : '';
        const mine = await store.as(ANA).readSecret(id);
        expect(mine.ok && mine.value?.result.dice).toHaveLength(2);
        for (const other of [BEN, GM, GM2, 'carol']) {
          expect(await store.as(other).readSecret(id)).toStrictEqual({ ok: true, value: null });
        }
      });

      test('the gms read a gm roll and the players do not', async () => {
        const store = table();
        const reply = await store.as(GM).roll(hidden('gm'));
        const id = reply.ok ? reply.value.id : '';
        for (const gm of [GM, GM2]) {
          const secret = await store.as(gm).readSecret(id);
          expect(secret.ok && secret.value?.rollId).toBe(id);
        }
        for (const other of [ANA, BEN, 'carol']) {
          expect(await store.as(other).readSecret(id)).toStrictEqual({ ok: true, value: null });
        }
      });

      test('a roll without a secret has nothing to read', async () => {
        const store = table();
        const reply = await store.as(ANA).roll(request());
        expect(await store.as(ANA).readSecret(reply.ok ? reply.value.id : '')).toStrictEqual({
          ok: true,
          value: null,
        });
        expect(await store.as(ANA).readSecret('nope')).toStrictEqual({ ok: true, value: null });
      });

      test('a gm reveals a gm roll: result and salt become public, the commitment verifies', async () => {
        const store = table();
        const sealed = await store.as(GM).roll(hidden('gm'));
        const id = sealed.ok ? sealed.value.id : '';
        const secret = await store.as(GM2).readSecret(id);
        const revealed = await store.as(GM2).reveal(id);
        expect(revealed.ok && revealed.value).toMatchObject({
          id,
          visibility: 'gm',
          commitment: sealed.ok ? sealed.value.commitment : null,
          animSeed: sealed.ok ? sealed.value.animSeed : null,
          result: secret.ok ? secret.value?.result : null,
          salt: secret.ok ? secret.value?.salt : null,
        });
      });

      test('revealing again gives the same roll', async () => {
        const store = table();
        const sealed = await store.as(GM).roll(hidden('gm'));
        const id = sealed.ok ? sealed.value.id : '';
        const first = await store.as(GM).reveal(id);
        expect(await store.as(GM).reveal(id)).toStrictEqual(first);
        expect(await store.as(GM2).reveal(id)).toStrictEqual(first);
      });

      test('a player, a stranger, a self roll and an unknown roll cannot be revealed', async () => {
        const store = table();
        const gmRoll = await store.as(GM).roll(hidden('gm'));
        const selfRoll = await store
          .as(GM)
          .roll(hidden('self', { requestKey: 'b0000000-0000-4000-8000-000000000006' }));
        const forbidden = { ok: false, error: 'forbidden' };
        const gmId = gmRoll.ok ? gmRoll.value.id : '';
        const selfId = selfRoll.ok ? selfRoll.value.id : '';
        expect(await store.as(ANA).reveal(gmId)).toStrictEqual(forbidden);
        expect(await store.as('carol').reveal(gmId)).toStrictEqual(forbidden);
        expect(await store.as(GM).reveal(selfId)).toStrictEqual(forbidden);
        expect(await store.as(GM).reveal('e0000000-0000-4000-8000-000000000009')).toStrictEqual(
          forbidden,
        );
        expect(await store.as(GM).reveal('nope')).toStrictEqual({
          ok: false,
          error: 'invalid_request',
        });
      });

      test('the export of secrets holds those of the rolls the person made, and no others', async () => {
        const store = table();
        const mine = await store.as(ANA).roll(hidden('self'));
        await store
          .as(GM)
          .roll(hidden('gm', { requestKey: 'b0000000-0000-4000-8000-000000000007' }));
        const exported = await store.as(ANA).exportSecretsMine();
        expect(exported.ok && exported.value.map((secret) => secret.rollId)).toStrictEqual([
          mine.ok ? mine.value.id : '',
        ]);
        expect(await store.as(GM2).exportSecretsMine()).toStrictEqual({ ok: true, value: [] });
        const gms = await store.as(GM).exportSecretsMine();
        expect(gms.ok && gms.value).toHaveLength(1);
      });

      test('the export of rolls holds the sealed rolls of the person with no result', async () => {
        const store = table();
        await store.as(ANA).roll(hidden('self'));
        const exported = await store.as(ANA).exportMine();
        expect(exported.ok && exported.value.map((roll) => roll.result)).toStrictEqual([null]);
      });
    });
  });
}

import { describe, expect, test } from 'vitest';
import type { RollStore } from '../../../src/server/dice/ports';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { sequenceRng } from '../../fakes/sequenceRng';

const CAMPAIGN = 'a0000000-0000-4000-8000-000000000001';
const OTHER_CAMPAIGN = 'a0000000-0000-4000-8000-000000000009';
const ANA = '11111111-1111-4111-8111-111111111111';
const BEN = '22222222-2222-4222-8222-222222222222';
const KEY = 'b0000000-0000-4000-8000-000000000002';
const TOKEN = 'c0000000-0000-4000-8000-000000000003';

const body = (extra: object = {}) => ({
  campaignId: CAMPAIGN,
  spec: '1d20+5>=15',
  purpose: 'Ataque',
  requestKey: KEY,
  ...extra,
});

function setup(values: readonly number[] = [14, 123456], options = {}) {
  const store = createFakeRollStore(options);
  store.addMember(CAMPAIGN, ANA);
  store.addMember(CAMPAIGN, BEN);
  const rng = sequenceRng(values);
  const roll = createRollHandler({ store, membership: store, rng });
  return { store, rng, roll };
}

describe('a roll', () => {
  test('is stored with the outcome of the dice, the draw of the seed and who made it', async () => {
    const { roll, store } = setup();
    const reply = await roll(ANA, body());
    expect(reply).toStrictEqual({
      ok: true,
      roll: {
        id: '00000000-0000-4000-8000-000000000001',
        campaign_id: CAMPAIGN,
        actor_id: ANA,
        actor_token_id: null,
        spec: '1d20+5>=15',
        purpose: 'Ataque',
        outcome: {
          dice: [{ term: 0, sides: 20, value: 14, discarded: false }],
          total: 19,
          success: true,
          hit: null,
        },
        total: 19,
        success: true,
        anim_seed: 123456,
        visibility: 'public',
        commitment: null,
        source: 'server',
        request_key: KEY,
        created_at: '2026-12-14T10:00:00.000Z',
      },
    });
    expect(store.rows).toHaveLength(1);
  });

  test('draws the dice first and the animation seed after, from the whole 32 bit range', async () => {
    const { roll, rng } = setup([3, 99]);
    await roll(ANA, body({ spec: '1d6' }));
    expect(rng.asked).toStrictEqual([
      [1, 6],
      [0, 4294967295],
    ]);
  });

  test('has an animation seed that does not depend on the dice', async () => {
    const low = await setup([1, 777]).roll(ANA, body({ spec: '1d20' }));
    const high = await setup([20, 777]).roll(ANA, body({ spec: '1d20' }));
    expect(low.ok && high.ok && [low.roll.total, high.roll.total]).toStrictEqual([1, 20]);
    expect(low.ok && high.ok && [low.roll.anim_seed, high.roll.anim_seed]).toStrictEqual([
      777, 777,
    ]);
  });

  test('is made with the notation exactly as sent, without the token when there is none', async () => {
    const reply = await setup([2, 5]).roll(ANA, body({ spec: '1D6', purpose: '' }));
    expect(
      reply.ok && [reply.roll.spec, reply.roll.purpose, reply.roll.actor_token_id],
    ).toStrictEqual(['1D6', '', null]);
  });

  test('is refused if it brings a token, until tokens exist', async () => {
    const { roll, store } = setup();
    expect(await roll(ANA, body({ actorTokenId: TOKEN }))).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(store.rows).toHaveLength(0);
  });

  test('ignores a seed, a total or an outcome that the body brings', async () => {
    const plain = await setup().roll(ANA, body());
    const forged = await setup().roll(
      ANA,
      body({
        seed: 1,
        animSeed: 2,
        anim_seed: 3,
        total: 99,
        outcome: { total: 99 },
        success: false,
      }),
    );
    expect(forged).toStrictEqual(plain);
  });
});

describe('the same request key', () => {
  test('gives back the same roll and does not roll again', async () => {
    const { roll, store, rng } = setup([14, 5, 20, 6]);
    const first = await roll(ANA, body());
    const again = await roll(ANA, body());
    expect(again).toStrictEqual(first);
    expect(store.rows).toHaveLength(1);
    expect(rng.asked).toHaveLength(2);
  });

  test('gives back the first roll even if the retry asks for another notation', async () => {
    const { roll } = setup();
    const first = await roll(ANA, body());
    const again = await roll(ANA, body({ spec: '10d100', purpose: 'Otra cosa' }));
    expect(again).toStrictEqual(first);
  });

  test('gives back the first roll even if the retry notation is invalid', async () => {
    const { roll } = setup();
    const first = await roll(ANA, body());
    expect(await roll(ANA, body({ spec: 'nope' }))).toStrictEqual(first);
  });

  test('is one roll for each campaign, and a new key is a new roll', async () => {
    const { roll, store } = setup([1, 2, 3, 4, 5, 6]);
    store.addMember(OTHER_CAMPAIGN, ANA);
    const one = await roll(ANA, body());
    const elsewhere = await roll(ANA, body({ campaignId: OTHER_CAMPAIGN }));
    const fresh = await roll(ANA, body({ requestKey: 'b0000000-0000-4000-8000-000000000003' }));
    expect(store.rows).toHaveLength(3);
    expect(
      one.ok &&
        elsewhere.ok &&
        fresh.ok &&
        new Set([one.roll.id, elsewhere.roll.id, fresh.roll.id]).size,
    ).toBe(3);
  });

  test('is not another person’s roll to take', async () => {
    const { roll } = setup();
    await roll(ANA, body());
    expect(await roll(BEN, body())).toStrictEqual({ ok: false, error: 'conflict' });
  });

  test('answers with the roll that won when two requests race', async () => {
    const real = createFakeRollStore();
    real.addMember(CAMPAIGN, ANA);
    const rng = sequenceRng([14, 5, 3, 4]);
    const firstRoll = createRollHandler({ store: real, membership: real, rng });
    let hide = true;
    const racing: RollStore = {
      findByKey: async (campaign, key) => (hide ? null : real.findByKey(campaign, key)),
      insert: async (roll) => {
        await firstRoll(ANA, body());
        hide = false;
        return real.insert(roll);
      },
    };
    const second = createRollHandler({ store: racing, membership: real, rng });
    const reply = await second(ANA, body());
    expect(reply).toStrictEqual({ ok: true, roll: real.rows[0] });
    expect(real.rows).toHaveLength(1);
  });

  test('is unavailable if a raced roll cannot be found afterwards', async () => {
    const store: RollStore = {
      findByKey: async () => null,
      insert: async () => ({ ok: false, error: 'duplicate' }),
    };
    const real = createFakeRollStore();
    real.addMember(CAMPAIGN, ANA);
    const roll = createRollHandler({ store, membership: real, rng: sequenceRng([1, 1]) });
    expect(await roll(ANA, body())).toStrictEqual({ ok: false, error: 'unavailable' });
  });
});

describe('a request that is refused', () => {
  test('without a valid body does not even look at the campaign', async () => {
    const calls: string[] = [];
    const store = createFakeRollStore();
    const roll = createRollHandler({
      store,
      membership: {
        isMember: async () => {
          calls.push('member');
          return true;
        },
      },
      rng: sequenceRng([]),
    });
    expect(await roll(ANA, { spec: '1d20' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(calls).toStrictEqual([]);
  });

  test('from someone outside the campaign is refused before the dice are touched', async () => {
    const { roll, store, rng } = setup();
    const reply = await roll('33333333-3333-4333-8333-333333333333', body());
    expect(reply).toStrictEqual({ ok: false, error: 'not_member' });
    expect(rng.asked).toStrictEqual([]);
    expect(store.rows).toHaveLength(0);
  });

  test('for a campaign that does not exist looks the same as for one that is not theirs', async () => {
    const { roll } = setup();
    expect(await roll(ANA, body({ campaignId: OTHER_CAMPAIGN }))).toStrictEqual({
      ok: false,
      error: 'not_member',
    });
  });

  test.each([
    '',
    '0d6',
    '1d1',
    '1000000d1000000',
    'x'.repeat(5000),
    '2d6+',
    '(1d6)',
    '1d6+(2d4)',
    '1d6--2',
    '1d6>=',
  ])('with the notation %j asks for new dice and rolls nothing', async (spec) => {
    const { roll, store, rng } = setup();
    expect(await roll(ANA, body({ spec }))).toStrictEqual({ ok: false, error: 'invalid_spec' });
    expect(rng.asked).toStrictEqual([]);
    expect(store.rows).toHaveLength(0);
  });

  test('passes on the limits of the store as they are', async () => {
    const perMinute = setup([1, 1, 1, 1, 1, 1], { perMinute: 1 });
    await perMinute.roll(ANA, body());
    expect(
      await perMinute.roll(ANA, body({ requestKey: 'b0000000-0000-4000-8000-000000000003' })),
    ).toStrictEqual({ ok: false, error: 'rate_limited' });
    const full = setup([1, 1, 1, 1], { perCampaign: 0 });
    expect(await full.roll(ANA, body())).toStrictEqual({ ok: false, error: 'campaign_full' });
    const down: RollStore = {
      findByKey: async () => null,
      insert: async () => ({ ok: false, error: 'unavailable' }),
    };
    const broken = createRollHandler({
      store: down,
      membership: full.store,
      rng: sequenceRng([1, 1]),
    });
    expect(await broken(ANA, body())).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('lets an unexpected failure of the dice rise instead of hiding it as a bad notation', async () => {
    const { store } = setup();
    const roll = createRollHandler({
      store,
      membership: store,
      rng: {
        nextInt() {
          throw new RangeError('boom');
        },
      },
    });
    await expect(roll(ANA, body())).rejects.toThrow('boom');
  });
});

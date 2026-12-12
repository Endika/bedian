import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { computeCommitment } from '../../../src/domain/dice/commitment';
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
const HIDDEN_ID = 'd0000000-0000-4000-8000-000000000004';
const GM = '44444444-4444-4444-8444-444444444444';

const crypto = { sha256: webCryptoSha256, newId: () => HIDDEN_ID };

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
  store.addMember(CAMPAIGN, GM, 'gm');
  const rng = sequenceRng(values);
  const roll = createRollHandler({ store, membership: store, rng, ...crypto });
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
        salt: null,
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
    const firstRoll = createRollHandler({ store: real, membership: real, rng, ...crypto });
    let hide = true;
    const racing: RollStore = {
      findByKey: async (campaign, key) => (hide ? null : real.findByKey(campaign, key)),
      insertHidden: real.insertHidden,
      insert: async (roll) => {
        await firstRoll(ANA, body());
        hide = false;
        return real.insert(roll);
      },
    };
    const second = createRollHandler({ store: racing, membership: real, rng, ...crypto });
    const reply = await second(ANA, body());
    expect(reply).toStrictEqual({ ok: true, roll: real.rows[0] });
    expect(real.rows).toHaveLength(1);
  });

  test('is unavailable if a raced roll cannot be found afterwards', async () => {
    const store: RollStore = {
      findByKey: async () => null,
      insert: async () => ({ ok: false, error: 'duplicate' }),
      insertHidden: async () => ({ ok: false, error: 'duplicate' }),
    };
    const real = createFakeRollStore();
    real.addMember(CAMPAIGN, ANA);
    const roll = createRollHandler({
      store,
      membership: real,
      rng: sequenceRng([1, 1]),
      ...crypto,
    });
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
        roleOf: async () => {
          calls.push('member');
          return 'player';
        },
      },
      rng: sequenceRng([]),
      ...crypto,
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
      insertHidden: async () => ({ ok: false, error: 'unavailable' }),
    };
    const broken = createRollHandler({
      store: down,
      membership: full.store,
      rng: sequenceRng([1, 1]),
      ...crypto,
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
      ...crypto,
    });
    await expect(roll(ANA, body())).rejects.toThrow('boom');
  });
});

describe('a hidden roll', () => {
  const SALT_BYTES = Array.from({ length: 32 }, (_, i) => i);
  const SALT = SALT_BYTES.map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const hidden = (visibility: string, extra: object = {}) => body({ visibility, ...extra });

  test('is stored sealed: the row has the commitment and nothing of the result', async () => {
    const { roll, store } = setup([14, 123456, ...SALT_BYTES]);
    const reply = await roll(GM, hidden('gm'));
    expect(reply.ok && reply.roll).toStrictEqual({
      id: HIDDEN_ID,
      campaign_id: CAMPAIGN,
      actor_id: GM,
      actor_token_id: null,
      spec: '1d20+5>=15',
      purpose: 'Ataque',
      outcome: null,
      total: null,
      success: null,
      anim_seed: 123456,
      visibility: 'gm',
      commitment: await computeCommitment(
        webCryptoSha256,
        HIDDEN_ID,
        '1d20+5>=15',
        {
          dice: [{ term: 0, sides: 20, value: 14, discarded: false }],
          total: 19,
          success: true,
          hit: null,
        },
        SALT,
      ),
      salt: null,
      source: 'server',
      request_key: KEY,
      created_at: '2026-12-14T10:00:00.000Z',
    });
    expect(JSON.stringify(reply)).not.toContain(SALT);
    expect(store.rows).toHaveLength(1);
  });

  test('keeps the result and a 32 byte salt in the secret, under the id of the roll', async () => {
    const { roll, store } = setup([14, 5, ...SALT_BYTES]);
    await roll(ANA, hidden('self'));
    expect(store.secrets).toStrictEqual([
      {
        roll_id: HIDDEN_ID,
        outcome: {
          dice: [{ term: 0, sides: 20, value: 14, discarded: false }],
          total: 19,
          success: true,
          hit: null,
        },
        outcome_text:
          '{"dice":[{"term":0,"sides":20,"value":14,"discarded":false}],"total":19,"success":true,"hit":null}',
        total: 19,
        success: true,
        salt: SALT,
      },
    ]);
  });

  test('draws the dice, then the seed, then 32 bytes for the salt, all from the same source', async () => {
    const { roll, rng } = setup([3, 99, ...SALT_BYTES]);
    await roll(ANA, hidden('self', { spec: '1d6' }));
    expect(rng.asked).toStrictEqual([[1, 6], [0, 4294967295], ...SALT_BYTES.map(() => [0, 255])]);
  });

  test('has an animation seed that does not depend on the result, as a public roll has', async () => {
    const low = await setup([1, 777, ...SALT_BYTES]).roll(ANA, hidden('self', { spec: '1d20' }));
    const high = await setup([20, 777, ...SALT_BYTES]).roll(ANA, hidden('self', { spec: '1d20' }));
    expect(low.ok && high.ok && [low.roll.anim_seed, high.roll.anim_seed]).toStrictEqual([
      777, 777,
    ]);
    expect(low.ok && high.ok && low.roll.commitment !== high.roll.commitment).toBe(true);
  });

  test('is asked of the gm only for the gm: a player is forbidden and nothing is rolled', async () => {
    const { roll, store, rng } = setup();
    expect(await roll(ANA, hidden('gm'))).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(rng.asked).toStrictEqual([]);
    expect(store.rows).toHaveLength(0);
  });

  test('is asked of a stranger as not a member, whatever the visibility', async () => {
    const { roll } = setup();
    for (const visibility of ['public', 'gm', 'self']) {
      expect(await roll('33333333-3333-4333-8333-333333333333', hidden(visibility))).toStrictEqual({
        ok: false,
        error: 'not_member',
      });
    }
  });

  test('is open to any member when it is for themself, a gm included', async () => {
    for (const person of [ANA, GM]) {
      const { roll } = setup([2, 5, ...SALT_BYTES]);
      const reply = await roll(person, hidden('self'));
      expect(reply.ok && [reply.roll.visibility, reply.roll.outcome]).toStrictEqual(['self', null]);
    }
  });

  test('refuses a visibility it does not know before looking at anything else', async () => {
    const { roll } = setup();
    expect(await roll(ANA, hidden('everyone'))).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test('with the same key gives back the sealed roll and rolls nothing', async () => {
    const { roll, store, rng } = setup([14, 5, ...SALT_BYTES, 1, 1]);
    const first = await roll(GM, hidden('gm'));
    const asked = rng.asked.length;
    expect(await roll(GM, hidden('gm'))).toStrictEqual(first);
    expect(rng.asked).toHaveLength(asked);
    expect(store.rows).toHaveLength(1);
    expect(store.secrets).toHaveLength(1);
  });

  test('passes on a refusal of the store and leaves no secret', async () => {
    const { roll, store } = setup([1, 1, ...SALT_BYTES], { perMinute: 0 });
    expect(await roll(GM, hidden('gm'))).toStrictEqual({ ok: false, error: 'rate_limited' });
    expect(store.secrets).toStrictEqual([]);
  });
});

import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { computeCommitment } from '../../../src/domain/dice/commitment';
import type { RollStore } from '../../../src/server/dice/ports';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { noRollEvents, recordingRollEvents } from '../../fakes/rollEvents';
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
  const roll = createRollHandler({
    store,
    membership: store,
    settings: store,
    events: noRollEvents,
    rng,
    ...crypto,
  });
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
    const firstRoll = createRollHandler({
      store: real,
      membership: real,
      settings: real,
      events: noRollEvents,
      rng,
      ...crypto,
    });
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
    const second = createRollHandler({
      store: racing,
      membership: real,
      settings: real,
      events: noRollEvents,
      rng,
      ...crypto,
    });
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
      settings: real,
      events: noRollEvents,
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
      settings: store,
      events: noRollEvents,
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
      settings: full.store,
      events: noRollEvents,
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
      settings: store,
      events: noRollEvents,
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

describe('a physical roll', () => {
  const physical = (extra: object = {}) =>
    body({ spec: '2d6+3>=10', purpose: 'Espada', source: 'physical', faces: [4, 5], ...extra });

  function table(allowed = true) {
    const made = setup([]);
    made.store.setPhysicalDice(CAMPAIGN, allowed);
    return made;
  }

  test('is stored with the outcome computed from the faces, the physical source and a fixed seed', async () => {
    const { roll, store, rng } = table();
    const reply = await roll(ANA, physical());
    expect(reply).toStrictEqual({
      ok: true,
      roll: {
        id: '00000000-0000-4000-8000-000000000001',
        campaign_id: CAMPAIGN,
        actor_id: ANA,
        actor_token_id: null,
        spec: '2d6+3>=10',
        purpose: 'Espada',
        outcome: {
          dice: [
            { term: 0, sides: 6, value: 4, discarded: false },
            { term: 0, sides: 6, value: 5, discarded: false },
          ],
          total: 12,
          success: true,
          hit: null,
        },
        total: 12,
        success: true,
        anim_seed: 0,
        visibility: 'public',
        commitment: null,
        salt: null,
        source: 'physical',
        request_key: KEY,
        created_at: '2026-12-14T10:00:00.000Z',
      },
    });
    expect(store.rows).toHaveLength(1);
    expect(rng.asked).toStrictEqual([]);
  });

  test('applies the keep rule and the hit verdict like a server roll', async () => {
    const { roll } = table();
    const kept = await roll(ANA, physical({ spec: '4d6kh3', faces: [2, 6, 3, 5] }));
    expect(kept.ok && kept.roll.total).toBe(14);
    const hit = await roll(
      ANA,
      physical({
        spec: '1d6[6-5-4(3)]',
        faces: [3],
        requestKey: 'b0000000-0000-4000-8000-000000000009',
      }),
    );
    expect(hit.ok && hit.roll.outcome?.hit).toBe('hits-if-slow');
  });

  test('can be made by a player and by the gm', async () => {
    const { roll } = table();
    expect((await roll(ANA, physical())).ok).toBe(true);
    const second = await roll(GM, physical({ requestKey: 'b0000000-0000-4000-8000-000000000008' }));
    expect(second.ok && second.roll.actor_id).toBe(GM);
  });

  test('is refused while the table has the option off, and nothing is stored', async () => {
    const { roll, store } = table(false);
    expect(await roll(ANA, physical())).toStrictEqual({ ok: false, error: 'physical_disabled' });
    expect(store.rows).toHaveLength(0);
  });

  test('is accepted again when the option is turned back on, and the server dice never needed it', async () => {
    const { roll, store } = setup([7, 5]);
    expect(await roll(ANA, physical())).toStrictEqual({ ok: false, error: 'physical_disabled' });
    expect((await roll(ANA, body({ spec: '1d20' }))).ok).toBe(true);
    store.setPhysicalDice(CAMPAIGN, true);
    expect((await roll(ANA, physical())).ok).toBe(true);
  });

  test('uses the option of its own campaign', async () => {
    const { roll, store } = table();
    store.addMember(OTHER_CAMPAIGN, ANA);
    expect(await roll(ANA, physical({ campaignId: OTHER_CAMPAIGN }))).toStrictEqual({
      ok: false,
      error: 'physical_disabled',
    });
  });

  test('is refused to someone who is not a member before the option is looked at', async () => {
    const { roll } = table();
    expect(await roll('99999999-9999-4999-8999-999999999999', physical())).toStrictEqual({
      ok: false,
      error: 'not_member',
    });
  });

  test('is refused if the table turns the option off just before it is stored', async () => {
    const { store } = table();
    const racing: RollStore = {
      findByKey: store.findByKey,
      insertHidden: store.insertHidden,
      insert: async () => ({ ok: false, error: 'forbidden' }),
    };
    const roll = createRollHandler({
      store: racing,
      membership: store,
      settings: store,
      events: noRollEvents,
      rng: sequenceRng([]),
      ...crypto,
    });
    expect(await roll(ANA, physical())).toStrictEqual({ ok: false, error: 'physical_disabled' });
    const server = await roll(ANA, body());
    expect(server).toStrictEqual({ ok: false, error: 'forbidden' });
  });

  test('passes on any other refusal of the store as it is', async () => {
    const { store } = table();
    store.setPhysicalDice(CAMPAIGN, true);
    const limited: RollStore = {
      findByKey: store.findByKey,
      insertHidden: store.insertHidden,
      insert: async () => ({ ok: false, error: 'rate_limited' }),
    };
    const roll = createRollHandler({
      store: limited,
      membership: store,
      settings: store,
      events: noRollEvents,
      rng: sequenceRng([]),
      ...crypto,
    });
    expect(await roll(ANA, physical())).toStrictEqual({ ok: false, error: 'rate_limited' });
  });

  test('checks the option before it looks at the faces or the notation', async () => {
    const { roll } = table(false);
    const disabled = { ok: false, error: 'physical_disabled' };
    expect(await roll(ANA, physical({ faces: [4] }))).toStrictEqual(disabled);
    expect(await roll(ANA, physical({ spec: 'banana' }))).toStrictEqual(disabled);
    expect(await roll(ANA, physical({ faces: [9, 9] }))).toStrictEqual(disabled);
  });

  test('is refused with a face outside its die, at both ends of every die', async () => {
    const { roll, store } = table();
    const refused = { ok: false, error: 'face_out_of_range' };
    expect(await roll(ANA, physical({ spec: '1d6', faces: [0] }))).toStrictEqual(refused);
    expect(await roll(ANA, physical({ spec: '1d6', faces: [7] }))).toStrictEqual(refused);
    expect(await roll(ANA, physical({ spec: '1d100', faces: [101] }))).toStrictEqual(refused);
    expect(await roll(ANA, physical({ spec: '1d4+1d20', faces: [5, 20] }))).toStrictEqual(refused);
    expect(store.rows).toHaveLength(0);
    const edges = [
      ['1d6', 1],
      ['1d6', 6],
      ['1d100', 100],
    ] as const;
    for (const [n, [spec, face]] of edges.entries()) {
      const key = `b0000000-0000-4000-8000-00000000010${n}`;
      expect((await roll(ANA, physical({ spec, faces: [face], requestKey: key }))).ok).toBe(true);
    }
  });

  test('is refused when the number of faces is not the number of dice', async () => {
    const { roll, store } = table();
    const refused = { ok: false, error: 'wrong_dice_count' };
    expect(await roll(ANA, physical({ faces: [4] }))).toStrictEqual(refused);
    expect(await roll(ANA, physical({ faces: [4, 5, 6] }))).toStrictEqual(refused);
    expect(await roll(ANA, physical({ faces: [] }))).toStrictEqual(refused);
    expect(await roll(ANA, physical({ spec: '4d6kh3', faces: [1, 2, 3] }))).toStrictEqual(refused);
    expect(store.rows).toHaveLength(0);
  });

  test('is refused with a notation that does not exist', async () => {
    const { roll } = table();
    expect(await roll(ANA, physical({ spec: 'banana', faces: [1] }))).toStrictEqual({
      ok: false,
      error: 'invalid_spec',
    });
  });

  test('never trusts a total or an outcome of the body', async () => {
    const { roll } = table();
    const reply = await roll(
      ANA,
      physical({ total: 99, success: false, outcome: { total: 1 }, anim_seed: 5 }),
    );
    expect(reply.ok && [reply.roll.total, reply.roll.anim_seed]).toStrictEqual([12, 0]);
  });

  test('is never hidden: a hidden physical roll is an invalid request', async () => {
    const { roll, store } = table();
    for (const visibility of ['gm', 'self']) {
      expect(await roll(GM, physical({ visibility }))).toStrictEqual({
        ok: false,
        error: 'invalid_request',
      });
    }
    expect(store.rows).toHaveLength(0);
  });

  test('with the same key gives back the first roll, even if the option is off by then', async () => {
    const { roll, store } = table();
    const first = await roll(ANA, physical());
    store.setPhysicalDice(CAMPAIGN, false);
    expect(await roll(ANA, physical())).toStrictEqual(first);
    expect(store.rows).toHaveLength(1);
  });

  test('a replay with other faces still gives the first roll', async () => {
    const { roll, store } = table();
    const first = await roll(ANA, physical());
    expect(await roll(ANA, physical({ faces: [1, 1] }))).toStrictEqual(first);
    expect(store.rows).toHaveLength(1);
  });
});

describe('a roll in the record', () => {
  function recorded() {
    const store = createFakeRollStore();
    store.addMember(CAMPAIGN, ANA);
    const events = recordingRollEvents();
    const roll = createRollHandler({
      store,
      membership: store,
      settings: store,
      events,
      rng: sequenceRng([14, 123456, 7, 99, ...Array.from({ length: 40 }, (_, i) => i + 1)]),
      ...crypto,
    });
    return { events, roll };
  }

  test('is told to the record once, as the row that was stored, and not again on a replay', async () => {
    const { events, roll } = recorded();
    const first = await roll(ANA, body());
    await roll(ANA, body());
    expect(events.rolls).toStrictEqual([first.ok ? first.roll : null]);
  });

  test('is told sealed when it is hidden', async () => {
    const { events, roll } = recorded();
    await roll(ANA, body({ visibility: 'self' }));
    expect(events.rolls).toHaveLength(1);
    expect(events.rolls[0]).toMatchObject({ visibility: 'self', total: null });
  });

  test('is not told when it is refused', async () => {
    const { events, roll } = recorded();
    await roll(ANA, body({ spec: 'nope' }));
    await roll(BEN, body());
    expect(events.rolls).toStrictEqual([]);
  });
});

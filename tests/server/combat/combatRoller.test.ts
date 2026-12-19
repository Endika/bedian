import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { createCombatRoller, silentRollEvents } from '../../../src/server/combat/combatRoller';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { sequenceRng } from '../../fakes/sequenceRng';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const OWNER = '11111111-1111-4111-8111-111111111111';
const KEY = 'e0000000-0000-4000-8000-000000000001';
const SECRET_ID = 'd0000000-0000-4000-8000-000000000004';

function setup(values: number[], options = {}) {
  const store = createFakeRollStore(options);
  store.addMember(CAMPAIGN, OWNER, 'gm');
  const roll = createRollHandler({
    store,
    membership: store,
    settings: store,
    events: silentRollEvents,
    rng: sequenceRng(values),
    sha256: webCryptoSha256,
    newId: () => SECRET_ID,
  });
  return { store, roller: createCombatRoller({ roll, secrets: store }) };
}

const request = (extra: object = {}) => ({
  campaignId: CAMPAIGN,
  rollerId: OWNER,
  requestKey: KEY,
  spec: '1d20+3',
  purpose: 'Iniciativa',
  visibility: 'public' as const,
  ...extra,
});

describe('a roll of a combat', () => {
  test('gives the id, the total and the natural d20 of a roll everyone can read', async () => {
    const { roller, store } = setup([14, 99]);
    expect(await roller(request())).toStrictEqual({
      ok: true,
      roll: { id: '00000000-0000-4000-8000-000000000001', spec: '1d20+3', total: 17, natural: 14 },
    });
    expect(store.rows[0]).toMatchObject({
      actor_id: OWNER,
      purpose: 'Iniciativa',
      visibility: 'public',
    });
  });

  test('reads a sealed roll from its secret, and leaves it sealed', async () => {
    const { roller, store } = setup([6, 99, ...Array.from({ length: 32 }, () => 1)]);
    const reply = await roller(request({ visibility: 'gm', spec: '1d20-2' }));
    expect(reply).toStrictEqual({
      ok: true,
      roll: { id: SECRET_ID, spec: '1d20-2', total: 4, natural: 6 },
    });
    expect(store.rows[0]).toMatchObject({ visibility: 'gm', total: null, outcome: null });
  });

  test('takes the d20 that is kept of two', async () => {
    const { roller } = setup([17, 4, 99]);
    expect(await roller(request({ spec: '2d20kl1+1' }))).toMatchObject({
      ok: true,
      roll: { natural: 4, total: 5 },
    });
  });

  test('has no natural when there is no d20', async () => {
    const { roller } = setup([5, 99]);
    expect(await roller(request({ spec: '1d6' }))).toMatchObject({
      ok: true,
      roll: { natural: 0, total: 5 },
    });
  });

  test('is the same roll when asked again with the same key', async () => {
    const { roller, store } = setup([14, 99]);
    const first = await roller(request());
    expect(await roller(request())).toStrictEqual(first);
    expect(store.rows).toHaveLength(1);
  });

  test('is a conflict when the key was used for another roll or by another person', async () => {
    const { roller, store } = setup([14, 99]);
    await roller(request());
    expect(await roller(request({ spec: '1d20+4' }))).toStrictEqual({
      ok: false,
      error: 'conflict',
    });
    store.addMember(CAMPAIGN, 'other', 'gm');
    expect(await roller(request({ rollerId: 'other' }))).toStrictEqual({
      ok: false,
      error: 'conflict',
    });
  });

  test('says when the person has rolled too much', async () => {
    const { roller } = setup([1, 2, 3, 4], { perMinute: 1 });
    await roller(request());
    expect(
      await roller(request({ requestKey: 'e0000000-0000-4000-8000-000000000002' })),
    ).toStrictEqual({
      ok: false,
      error: 'rate_limited',
    });
  });

  test('is unavailable for any other failure', async () => {
    const { roller } = setup([6, 99]);
    expect(await roller(request({ spec: 'banana' }))).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  test('is unavailable when a sealed roll has lost its secret', async () => {
    const { roller, store } = setup([6, 99, ...Array.from({ length: 32 }, () => 1)]);
    const sealed = request({ visibility: 'gm' });
    expect((await roller(sealed)).ok).toBe(true);
    store.secrets.length = 0;
    expect(await roller(sealed)).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('leaves nothing in the record, which has the line of the combat', async () => {
    await expect(silentRollEvents.rolled({} as never)).resolves.toBeUndefined();
    await expect(silentRollEvents.revealed({} as never, 'u')).resolves.toBeUndefined();
  });

  test('asks for no secret when everyone can read the roll', async () => {
    const { store } = setup([14, 99]);
    const asked: string[] = [];
    const roll = createRollHandler({
      store,
      membership: store,
      settings: store,
      events: silentRollEvents,
      rng: sequenceRng([14, 99]),
      sha256: webCryptoSha256,
      newId: () => SECRET_ID,
    });
    const roller = createCombatRoller({
      roll,
      secrets: {
        secretOf: async (id) => {
          asked.push(id);
          return null;
        },
      },
    });
    expect((await roller(request())).ok).toBe(true);
    expect(asked).toStrictEqual([]);
  });
});

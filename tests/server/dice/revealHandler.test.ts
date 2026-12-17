import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { RevealStore } from '../../../src/server/dice/ports';
import { createRevealHandler } from '../../../src/server/dice/revealHandler';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { noRollEvents, recordingRollEvents } from '../../fakes/rollEvents';
import { sequenceRng } from '../../fakes/sequenceRng';

const CAMPAIGN = 'a0000000-0000-4000-8000-000000000001';
const OTHER_CAMPAIGN = 'a0000000-0000-4000-8000-000000000009';
const GM = '11111111-1111-4111-8111-111111111111';
const GM2 = '55555555-5555-4555-8555-555555555555';
const PLAYER = '22222222-2222-4222-8222-222222222222';
const OTHER_GM = '66666666-6666-4666-8666-666666666666';
const ROLL = 'd0000000-0000-4000-8000-000000000004';
const SELF_ROLL = 'd0000000-0000-4000-8000-000000000005';
const SALT_BYTES = Array.from({ length: 32 }, (_, i) => i + 1);

async function setup() {
  const store = createFakeRollStore();
  store.addMember(CAMPAIGN, GM, 'gm');
  store.addMember(CAMPAIGN, GM2, 'gm');
  store.addMember(CAMPAIGN, PLAYER);
  store.addMember(OTHER_CAMPAIGN, OTHER_GM, 'gm');
  const ids = [ROLL, SELF_ROLL];
  const roll = createRollHandler({
    store,
    membership: store,
    settings: store,
    events: noRollEvents,
    rng: sequenceRng([14, 5, ...SALT_BYTES, 7, 6, ...SALT_BYTES]),
    sha256: webCryptoSha256,
    newId: () => ids.shift() as string,
  });
  const body = (visibility: string, n: number) => ({
    campaignId: CAMPAIGN,
    spec: '1d20',
    purpose: '',
    requestKey: `b0000000-0000-4000-8000-00000000000${n}`,
    visibility,
  });
  await roll(GM, body('gm', 1));
  await roll(GM, body('self', 2));
  return { store, reveal: createRevealHandler({ store, events: noRollEvents }) };
}

const ask = (rollId: unknown) => ({ action: 'reveal', rollId });

describe('revealing a gm roll', () => {
  test('puts the result, the verdict and the salt of the secret into the public row', async () => {
    const { reveal, store } = await setup();
    const secret = store.secrets[0];
    const reply = await reveal(GM, ask(ROLL));
    expect(reply.ok && reply.roll).toMatchObject({
      id: ROLL,
      outcome: secret?.outcome,
      total: 14,
      success: null,
      salt: secret?.salt,
    });
    expect(store.rows[0]).toMatchObject({ total: 14, salt: secret?.salt });
  });

  test('leaves the commitment, the seed and every other column as they were', async () => {
    const { reveal, store } = await setup();
    const before = { ...(store.rows[0] as object) };
    await reveal(GM, ask(ROLL));
    expect(store.rows[0]).toMatchObject({
      ...before,
      outcome: expect.anything(),
      total: 14,
      salt: expect.any(String),
    });
  });

  test('is open to any gm of the campaign, not only the one who rolled', async () => {
    const { reveal } = await setup();
    expect((await reveal(GM2, ask(ROLL))).ok).toBe(true);
  });

  test('twice gives the same row and changes nothing', async () => {
    const { reveal, store } = await setup();
    const first = await reveal(GM, ask(ROLL));
    const snapshot = JSON.stringify(store.rows);
    expect(await reveal(GM2, ask(ROLL))).toStrictEqual(first);
    expect(JSON.stringify(store.rows)).toBe(snapshot);
  });

  test('accepts the id in capitals', async () => {
    const { reveal } = await setup();
    expect((await reveal(GM, ask(ROLL.toUpperCase()))).ok).toBe(true);
  });
});

describe('a reveal that is refused', () => {
  test.each([
    ['a player', PLAYER, ROLL],
    ['a gm of another campaign', OTHER_GM, ROLL],
    ['a stranger', '99999999-9999-4999-8999-999999999999', ROLL],
    ['a gm, for a self roll', GM, SELF_ROLL],
    ['a roll that does not exist', GM, 'e0000000-0000-4000-8000-000000000009'],
  ])('by %s is forbidden, and the same for all of them', async (_name, person, roll) => {
    const { reveal, store } = await setup();
    const before = JSON.stringify(store.rows);
    expect(await reveal(person, ask(roll))).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(JSON.stringify(store.rows)).toBe(before);
  });

  test.each([
    ['no body', undefined],
    ['null', null],
    ['an array', [ROLL]],
    ['a string', ROLL],
    ['no id', { action: 'reveal' }],
    ['an id that is a number', ask(5)],
    ['an id inside a list', ask([ROLL])],
    ['an id that is not a uuid', ask('r1')],
    ['an id with a trailing newline', ask(`${ROLL}\n`)],
  ])('with %s is an invalid request and looks at nothing', async (_name, body) => {
    const looked: string[] = [];
    const spy: RevealStore = {
      reveal: async (id) => {
        looked.push(id);
        return { ok: true, roll: {} as never };
      },
    };
    expect(await createRevealHandler({ store: spy, events: noRollEvents })(GM, body)).toStrictEqual(
      {
        ok: false,
        error: 'invalid_request',
      },
    );
    expect(looked).toStrictEqual([]);
  });

  test('passes on a store that is down as unavailable', async () => {
    const down: RevealStore = { reveal: async () => ({ ok: false, error: 'unavailable' }) };
    expect(
      await createRevealHandler({ store: down, events: noRollEvents })(GM, ask(ROLL)),
    ).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('a reveal in the record', () => {
  test('is told to the record with the row and the gm who revealed it', async () => {
    const { store } = await setup();
    const events = recordingRollEvents();
    const reveal = createRevealHandler({ store, events });
    const reply = await reveal(GM2, ask(ROLL));
    expect(events.reveals).toStrictEqual([{ roll: reply.ok ? reply.roll : null, userId: GM2 }]);
  });

  test('is not told when it is refused', async () => {
    const { store } = await setup();
    const events = recordingRollEvents();
    const reveal = createRevealHandler({ store, events });
    await reveal(PLAYER, ask(ROLL));
    await reveal(GM, ask('nope'));
    expect(events.reveals).toStrictEqual([]);
  });
});

import { describe, expect, test } from 'vitest';
import { createSupabaseCombat } from '../../../src/infrastructure/supabase/supabaseCombat';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const KEY = 'a0000000-0000-4000-8000-000000000002';

const httpError = (code: string) => ({
  name: 'FunctionsHttpError',
  context: { json: async () => ({ error: code }) },
});

function fakeApi(reply: { data?: unknown; error?: unknown } | { throws: unknown }) {
  const calls: { name: string; body: object }[] = [];
  return {
    calls,
    gateway: createSupabaseCombat({
      functions: {
        async invoke(name, { body }) {
          calls.push({ name, body });
          if ('throws' in reply) throw reply.throws;
          return { data: reply.data ?? null, error: reply.error ?? null };
        },
      },
    }),
  };
}

describe('view', () => {
  test('asks as the viewer and reads the combat', async () => {
    const { gateway, calls } = fakeApi({
      data: { combat: { id: 'c', version: 1, round: 1, entries: [] } },
    });
    expect(await gateway.view(CAMPAIGN, 'party')).toStrictEqual({
      ok: true,
      value: { id: 'c', version: 1, round: 1, entries: [] },
    });
    expect(calls).toStrictEqual([
      { name: 'combat/view', body: { campaignId: CAMPAIGN, viewer: 'party' } },
    ]);
  });

  test('says there is none when there is none', async () => {
    const { gateway } = fakeApi({ data: { combat: null } });
    expect(await gateway.view(CAMPAIGN, 'gm')).toStrictEqual({ ok: true, value: null });
  });

  test('is unknown when the answer is not what it should be', async () => {
    const { gateway } = fakeApi({ data: { nothing: 1 } });
    expect(await gateway.view(CAMPAIGN, 'gm')).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test('says the code the function gave', async () => {
    const { gateway } = fakeApi({ error: httpError('forbidden') });
    expect(await gateway.view(CAMPAIGN, 'gm')).toStrictEqual({ ok: false, error: 'forbidden' });
  });

  test('is a network failure when the request never got there, thrown or returned', async () => {
    const down = new TypeError('Failed to fetch');
    expect(await fakeApi({ throws: down }).gateway.view(CAMPAIGN, 'gm')).toStrictEqual({
      ok: false,
      error: 'network',
    });
    expect(await fakeApi({ error: down }).gateway.view(CAMPAIGN, 'gm')).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });

  test('is unavailable when there is no function behind the gateway', async () => {
    const { gateway } = fakeApi({ error: { name: 'FunctionsRelayError' } });
    expect(await gateway.view(CAMPAIGN, 'gm')).toStrictEqual({ ok: false, error: 'unavailable' });
  });
});

describe('start', () => {
  test('sends the creatures and who is surprised, with the key', async () => {
    const { gateway, calls } = fakeApi({
      data: { combatId: 'k', ended: false, round: 1, position: 1 },
    });
    const request = {
      campaignId: CAMPAIGN,
      requestKey: KEY,
      tokenIds: ['a', 'b'],
      surprised: ['b'],
    };
    expect(await gateway.start({ ...request })).toStrictEqual({
      ok: true,
      value: { combatId: 'k', ended: false, round: 1, position: 1 },
    });
    expect(calls).toStrictEqual([{ name: 'combat/start', body: request }]);
  });

  test('says why it was refused', async () => {
    const { gateway } = fakeApi({ error: httpError('no_foes') });
    const refused = await gateway.start({
      campaignId: CAMPAIGN,
      requestKey: KEY,
      tokenIds: [],
      surprised: [],
    });
    expect(refused).toStrictEqual({ ok: false, error: 'no_foes' });
  });
});

describe('endTurn', () => {
  test('sends the turn that was seen', async () => {
    const { gateway, calls } = fakeApi({ data: { ended: false, round: 2, position: 4 } });
    const answer = await gateway.endTurn({
      campaignId: CAMPAIGN,
      requestKey: KEY,
      round: 2,
      position: 3,
    });
    expect(answer).toStrictEqual({ ok: true, value: { ended: false, round: 2, position: 4 } });
    expect(calls).toStrictEqual([
      {
        name: 'combat/end-turn',
        body: { campaignId: CAMPAIGN, requestKey: KEY, round: 2, position: 3 },
      },
    ]);
  });

  test('says it is not the turn of the person', async () => {
    const { gateway } = fakeApi({ error: httpError('not_your_turn') });
    const answer = await gateway.endTurn({
      campaignId: CAMPAIGN,
      requestKey: KEY,
      round: 1,
      position: 1,
    });
    expect(answer).toStrictEqual({ ok: false, error: 'not_your_turn' });
  });
});

describe('end', () => {
  test('says whether there was a combat', async () => {
    const { gateway, calls } = fakeApi({ data: { ended: true } });
    expect(await gateway.end(CAMPAIGN)).toStrictEqual({ ok: true, value: true });
    expect(calls).toStrictEqual([{ name: 'combat/end', body: { campaignId: CAMPAIGN } }]);
  });

  test('is unknown for a code nobody knows', async () => {
    const { gateway } = fakeApi({ error: httpError('teapot') });
    expect(await gateway.end(CAMPAIGN)).toStrictEqual({ ok: false, error: 'unknown' });
  });
});

describe('holdReaction', () => {
  const request = {
    campaignId: CAMPAIGN,
    tokenId: 'a0000000-0000-4000-8000-000000000009',
    hold: true,
  };

  test('sends the creature and whether to keep its reaction, and says it is done', async () => {
    const { gateway, calls } = fakeApi({ data: {} });
    expect(await gateway.holdReaction(request)).toStrictEqual({ ok: true, value: true });
    expect(calls).toStrictEqual([{ name: 'combat/hold', body: request }]);
  });

  test('says why it was refused, and refuses an answer that is not an object', async () => {
    expect(
      await fakeApi({ error: httpError('token_not_found') }).gateway.holdReaction(request),
    ).toStrictEqual({ ok: false, error: 'token_not_found' });
    expect(await fakeApi({ data: 3 }).gateway.holdReaction(request)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('act', () => {
  const request = {
    campaignId: CAMPAIGN,
    requestKey: KEY,
    tokenId: 'a0000000-0000-4000-8000-000000000009',
    act: { kind: 'action', action: 'dash' },
  } as const;

  test('sends the key, the creature and what it does, and reads the turn', async () => {
    const { gateway, calls } = fakeApi({ data: { round: 2, position: 3, replayed: true } });
    expect(await gateway.act(request)).toStrictEqual({
      ok: true,
      value: { round: 2, position: 3, attack: null, saves: [] },
    });
    expect(calls).toStrictEqual([
      {
        name: 'combat/act',
        body: {
          campaignId: CAMPAIGN,
          requestKey: KEY,
          tokenId: 'a0000000-0000-4000-8000-000000000009',
          act: { kind: 'action', action: 'dash' },
        },
      },
    ]);
  });

  test.each(['cannot_act', 'nothing_left', 'not_prone', 'turn_moved', 'not_your_turn', 'conflict'])(
    'says why it was refused: %s',
    async (code) => {
      const { gateway } = fakeApi({ error: httpError(code) });
      expect(await gateway.act(request)).toStrictEqual({ ok: false, error: code });
    },
  );

  test('is unknown when the answer is not a turn', async () => {
    const { gateway } = fakeApi({ data: { round: 'x' } });
    expect(await gateway.act(request)).toStrictEqual({ ok: false, error: 'unknown' });
  });
});

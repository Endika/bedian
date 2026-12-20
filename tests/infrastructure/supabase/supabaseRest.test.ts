import { describe, expect, test } from 'vitest';
import { ONE_NIGHT, ORDINARY_DAY } from '../../../src/application/rest/RestGateway';
import { createSupabaseRest } from '../../../src/infrastructure/supabase/supabaseRest';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const KEY = 'a0000000-0000-4000-8000-000000000002';

const REQUEST = {
  campaignId: CAMPAIGN,
  requestKey: KEY,
  day: 2,
  characterIds: null,
  kind: 'long',
  days: 1,
  interrupted: false,
  conditions: ORDINARY_DAY,
  confirmDeaths: false,
} as const;

const httpError = (code: string) => ({
  name: 'FunctionsHttpError',
  context: { json: async () => ({ error: code }) },
});

function fakeApi(reply: { data?: unknown; error?: unknown } | { throws: unknown }) {
  const calls: { name: string; body: object }[] = [];
  return {
    calls,
    gateway: createSupabaseRest({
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

describe('day', () => {
  test('asks for the view and reads the day', async () => {
    const { gateway, calls } = fakeApi({ data: { day: 3 } });
    expect(await gateway.day(CAMPAIGN)).toStrictEqual({ ok: true, value: 3 });
    expect(calls).toStrictEqual([{ name: 'rest/view', body: { campaignId: CAMPAIGN } }]);
  });

  test('is unknown when the answer is not what it should be', async () => {
    expect(await fakeApi({ data: { nothing: 1 } }).gateway.day(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('says the code the function gave', async () => {
    expect(await fakeApi({ error: httpError('forbidden') }).gateway.day(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'forbidden',
    });
  });

  test('is a network failure when the request never got there, thrown or returned', async () => {
    const down = new TypeError('Failed to fetch');
    expect(await fakeApi({ throws: down }).gateway.day(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'network',
    });
    expect(await fakeApi({ error: down }).gateway.day(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('preview', () => {
  test('names who it asks about and reads the members', async () => {
    const { gateway, calls } = fakeApi({ data: { day: 2, members: [] } });
    expect(await gateway.preview(CAMPAIGN, ['c1'], ORDINARY_DAY, ONE_NIGHT)).toStrictEqual({
      ok: true,
      value: { day: 2, members: [], needs: null, sleep: null, journey: null },
    });
    expect(calls).toStrictEqual([
      {
        name: 'rest/preview',
        body: {
          campaignId: CAMPAIGN,
          characterIds: ['c1'],
          kind: 'long',
          days: 1,
          ...ORDINARY_DAY,
        },
      },
    ]);
  });

  test('says what the game master said of the day', async () => {
    const { gateway, calls } = fakeApi({ data: { day: 2, members: [] } });
    const conditions = {
      foodHere: true,
      waterNear: false,
      corrections: { c1: { food: 'half' } },
    } as const;
    await gateway.preview(CAMPAIGN, null, conditions, { kind: 'sleepless', days: 7 });
    expect(calls[0]?.body).toStrictEqual({
      campaignId: CAMPAIGN,
      characterIds: null,
      kind: 'sleepless',
      days: 7,
      ...conditions,
    });
  });
});

describe('counting food and water', () => {
  test('asks for the mode and answers the one that was set', async () => {
    const { gateway, calls } = fakeApi({ data: { mode: 'count' } });
    expect(await gateway.setNeeds(CAMPAIGN, 'count')).toStrictEqual({ ok: true, value: 'count' });
    expect(calls).toStrictEqual([
      { name: 'rest/needs', body: { campaignId: CAMPAIGN, mode: 'count' } },
    ]);
  });

  test('fails with the code the server gives', async () => {
    const { gateway } = fakeApi({ error: httpError('forbidden') });
    expect(await gateway.setNeeds(CAMPAIGN, 'off')).toStrictEqual({
      ok: false,
      error: 'forbidden',
    });
  });
});

describe('the save of the nights without sleep', () => {
  test.each([true, false])('asks for it to be %s and answers what was set', async (on) => {
    const { gateway, calls } = fakeApi({ data: { on } });
    expect(await gateway.setSleepSaves(CAMPAIGN, on)).toStrictEqual({ ok: true, value: on });
    expect(calls).toStrictEqual([{ name: 'rest/sleep', body: { campaignId: CAMPAIGN, on } }]);
  });

  test('fails with the code the server gives', async () => {
    const { gateway } = fakeApi({ error: httpError('forbidden') });
    expect(await gateway.setSleepSaves(CAMPAIGN, true)).toStrictEqual({
      ok: false,
      error: 'forbidden',
    });
  });

  test('is unknown when the answer is not one', async () => {
    const { gateway } = fakeApi({ data: {} });
    expect(await gateway.setSleepSaves(CAMPAIGN, true)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('apply', () => {
  test('sends the day that was seen under its key and answers the day that begins', async () => {
    const { gateway, calls } = fakeApi({ data: { day: 3, replayed: true } });
    expect(await gateway.apply(REQUEST)).toStrictEqual({ ok: true, value: 3 });
    expect(calls).toStrictEqual([
      {
        name: 'rest/apply',
        body: {
          campaignId: CAMPAIGN,
          requestKey: KEY,
          day: 2,
          characterIds: null,
          kind: 'long',
          days: 1,
          interrupted: false,
          confirmDeaths: false,
          ...ORDINARY_DAY,
        },
      },
    ]);
  });

  test('says what the game master said of the day, and whether deaths are accepted', async () => {
    const { gateway, calls } = fakeApi({ data: { day: 2 } });
    const conditions = {
      foodHere: true,
      waterNear: false,
      corrections: { c1: { water: 'none' } },
    } as const;
    await gateway.apply({ ...REQUEST, conditions, confirmDeaths: true });
    expect(calls[0]?.body).toMatchObject({ ...conditions, confirmDeaths: true });
  });

  test('says the days of a journey', async () => {
    const { gateway, calls } = fakeApi({ data: { day: 9 } });
    await gateway.apply({ ...REQUEST, kind: 'sleepless', days: 7 });
    expect(calls[0]?.body).toMatchObject({ kind: 'sleepless', days: 7 });
  });

  test('says the kind of rest and whether it was interrupted', async () => {
    const { gateway, calls } = fakeApi({ data: { day: 2 } });
    await gateway.apply({ ...REQUEST, kind: 'short', interrupted: true });
    expect(calls[0]?.body).toMatchObject({ kind: 'short', interrupted: true });
  });

  test.each([
    'invalid_request',
    'campaign_not_found',
    'combat_running',
    'invalid_target',
    'nobody_to_rest',
    'someone_is_dying',
    'would_die',
    'no_short_rest',
    'cannot_spend',
    'day_moved',
    'conflict',
    'rate_limited',
    'unavailable',
  ])('knows the code %s', async (code) => {
    const { gateway } = fakeApi({ error: httpError(code) });
    expect(await gateway.apply(REQUEST)).toStrictEqual({ ok: false, error: code });
  });

  test('does not know a code it was not given', async () => {
    const { gateway } = fakeApi({ error: httpError('strange') });
    expect(await gateway.apply(REQUEST)).toStrictEqual({ ok: false, error: 'unknown' });
  });
});

describe('hit dice', () => {
  const short = {
    characterId: 'c1',
    hitPoints: { current: 5, max: 12 },
    dice: [{ sides: 8, total: 3, left: 2, roll: '1d8+2' }],
    open: false,
  };

  test('asks the view about the character and reads what it may see', async () => {
    const { gateway, calls } = fakeApi({ data: { day: 3, short } });
    expect(await gateway.hitDice(CAMPAIGN, 'c1')).toStrictEqual({
      ok: true,
      value: { ...short, needs: null },
    });
    expect(calls).toStrictEqual([
      { name: 'rest/view', body: { campaignId: CAMPAIGN, characterId: 'c1' } },
    ]);
  });

  test('are none for who may not see them', async () => {
    expect(await fakeApi({ data: { day: 3 } }).gateway.hitDice(CAMPAIGN, 'c1')).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('fail with the code of the function, or when the answer is not one', async () => {
    expect(
      await fakeApi({ error: httpError('campaign_not_found') }).gateway.hitDice(CAMPAIGN, 'c1'),
    ).toStrictEqual({ ok: false, error: 'campaign_not_found' });
    expect(
      await fakeApi({ data: { day: 3, short: 2 } }).gateway.hitDice(CAMPAIGN, 'c1'),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('spend', () => {
  const request = { campaignId: CAMPAIGN, characterId: 'c1', requestKey: KEY, sides: 8 };

  test('sends the die under its key and says what it healed', async () => {
    const { gateway, calls } = fakeApi({ data: { healed: 6 } });
    expect(await gateway.spend(request)).toStrictEqual({ ok: true, value: { healed: 6 } });
    expect(calls).toStrictEqual([{ name: 'rest/spend', body: request }]);
  });

  test.each(['no_short_rest', 'cannot_spend', 'forbidden', 'invalid_target'])(
    'knows the code %s',
    async (code) => {
      expect(await fakeApi({ error: httpError(code) }).gateway.spend(request)).toStrictEqual({
        ok: false,
        error: code,
      });
    },
  );

  test('is unknown when the answer is not one', async () => {
    expect(await fakeApi({ data: { healed: 'a lot' } }).gateway.spend(request)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

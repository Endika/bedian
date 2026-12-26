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
});

describe('counting food and water', () => {
  test('asks for the mode and answers the one that was set', async () => {
    const { gateway, calls } = fakeApi({ data: { mode: 'count' } });
    expect(await gateway.setNeeds(CAMPAIGN, 'count')).toStrictEqual({ ok: true, value: 'count' });
    expect(calls).toStrictEqual([
      { name: 'rest/needs', body: { campaignId: CAMPAIGN, mode: 'count' } },
    ]);
  });
});

describe('the save of the nights without sleep', () => {
  test.each([false])('asks for it to be %s and answers what was set', async (on) => {
    const { gateway, calls } = fakeApi({ data: { on } });
    expect(await gateway.setSleepSaves(CAMPAIGN, on)).toStrictEqual({ ok: true, value: on });
    expect(calls).toStrictEqual([{ name: 'rest/sleep', body: { campaignId: CAMPAIGN, on } }]);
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

  test.each(['nobody_to_rest'])('knows the code %s', async (code) => {
    const { gateway } = fakeApi({ error: httpError(code) });
    expect(await gateway.apply(REQUEST)).toStrictEqual({ ok: false, error: code });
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
});

describe('spend', () => {
  const request = { campaignId: CAMPAIGN, characterId: 'c1', requestKey: KEY, sides: 8 };

  test('sends the die under its key and says what it healed', async () => {
    const { gateway, calls } = fakeApi({ data: { healed: 6 } });
    expect(await gateway.spend(request)).toStrictEqual({ ok: true, value: { healed: 6 } });
    expect(calls).toStrictEqual([{ name: 'rest/spend', body: request }]);
  });

  test.each(['forbidden'])('knows the code %s', async (code) => {
    expect(await fakeApi({ error: httpError(code) }).gateway.spend(request)).toStrictEqual({
      ok: false,
      error: code,
    });
  });

  test('is unknown when the answer is not one', async () => {
    expect(await fakeApi({ data: { healed: 'a lot' } }).gateway.spend(request)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('casting a spell from the sheet', () => {
  const request = {
    campaignId: CAMPAIGN,
    characterId: 'c1',
    requestKey: KEY,
    spellId: 'web',
    level: 2,
  };

  test('sends it under its key', async () => {
    const { gateway, calls } = fakeApi({ data: { ok: true } });
    expect(await gateway.cast(request)).toStrictEqual({ ok: true });
    expect(calls).toStrictEqual([{ name: 'rest/cast', body: request }]);
  });

  test('is not taken as done with no answer', async () => {
    const { gateway } = fakeApi({ data: null });
    expect(await gateway.cast(request)).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test.each([
    'cast_by_ai',
    'spell_not_ready',
    'no_slot_needed',
    'no_slots_left',
    'armor_blocks',
    'forbidden',
  ])('knows the code %s', async (code) => {
    expect(await fakeApi({ error: httpError(code) }).gateway.cast(request)).toStrictEqual({
      ok: false,
      error: code,
    });
  });
});

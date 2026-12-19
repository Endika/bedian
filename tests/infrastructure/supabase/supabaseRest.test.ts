import { describe, expect, test } from 'vitest';
import { createSupabaseRest } from '../../../src/infrastructure/supabase/supabaseRest';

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
    expect(await gateway.preview(CAMPAIGN, ['c1'])).toStrictEqual({
      ok: true,
      value: { day: 2, members: [] },
    });
    expect(calls).toStrictEqual([
      { name: 'rest/preview', body: { campaignId: CAMPAIGN, characterIds: ['c1'] } },
    ]);
  });
});

describe('apply', () => {
  test('sends the day that was seen under its key and answers the day that begins', async () => {
    const { gateway, calls } = fakeApi({ data: { day: 3, replayed: true } });
    expect(
      await gateway.apply({ campaignId: CAMPAIGN, requestKey: KEY, day: 2, characterIds: null }),
    ).toStrictEqual({ ok: true, value: 3 });
    expect(calls).toStrictEqual([
      {
        name: 'rest/apply',
        body: { campaignId: CAMPAIGN, requestKey: KEY, day: 2, characterIds: null },
      },
    ]);
  });

  test.each([
    'invalid_request',
    'campaign_not_found',
    'combat_running',
    'invalid_target',
    'nobody_to_rest',
    'someone_is_dying',
    'day_moved',
    'conflict',
    'rate_limited',
    'unavailable',
  ])('knows the code %s', async (code) => {
    const { gateway } = fakeApi({ error: httpError(code) });
    expect(
      await gateway.apply({ campaignId: CAMPAIGN, requestKey: KEY, day: 2, characterIds: null }),
    ).toStrictEqual({ ok: false, error: code });
  });

  test('does not know a code it was not given', async () => {
    const { gateway } = fakeApi({ error: httpError('strange') });
    expect(
      await gateway.apply({ campaignId: CAMPAIGN, requestKey: KEY, day: 2, characterIds: null }),
    ).toStrictEqual({ ok: false, error: 'unknown' });
  });
});

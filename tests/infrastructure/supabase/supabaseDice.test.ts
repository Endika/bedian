import { describe, expect, test } from 'vitest';
import {
  createSupabaseDice,
  type SupabaseDiceApi,
} from '../../../src/infrastructure/supabase/supabaseDice';

const CAMPAIGN = 'a0000000-0000-4000-8000-000000000001';
const KEY = 'b0000000-0000-4000-8000-000000000002';
const TOKEN = 'c0000000-0000-4000-8000-000000000003';

const row = {
  id: 'r1',
  campaign_id: CAMPAIGN,
  actor_id: 'u1',
  actor_token_id: null,
  spec: '1d20',
  purpose: '',
  outcome: {
    dice: [{ term: 0, sides: 20, value: 9, discarded: false }],
    total: 9,
    success: null,
    hit: null,
  },
  total: 9,
  success: null,
  anim_seed: 7,
  visibility: 'public',
  commitment: null,
  source: 'server',
  request_key: KEY,
  created_at: '2026-12-14T10:00:00+00:00',
};

type Reply = { data?: unknown; error?: unknown } | { throws: unknown };

function fakeApi(invoke: Reply, rpc: Reply = { data: [] }) {
  const calls: unknown[] = [];
  const settle = async (reply: Reply) => {
    if ('throws' in reply) throw reply.throws;
    return { data: reply.data ?? null, error: reply.error ?? null };
  };
  const api: SupabaseDiceApi = {
    functions: {
      invoke(name, options) {
        calls.push({ name, options });
        return settle(invoke);
      },
    },
    rpc(fn) {
      calls.push({ rpc: fn });
      return settle(rpc);
    },
  };
  return { api, calls };
}

const httpError = (body: unknown, json = async () => body) => ({
  name: 'FunctionsHttpError',
  context: { json },
});

const request = { campaignId: CAMPAIGN, spec: '1d20', purpose: '', requestKey: KEY };

describe('roll', () => {
  test('calls the roll function with the fields of the request and nothing else', async () => {
    const { api, calls } = fakeApi({ data: row });
    await createSupabaseDice(api).roll({
      ...request,
      seed: 5,
      total: 20,
      actorTokenId: TOKEN,
    } as never);
    expect(calls).toStrictEqual([{ name: 'roll', options: { body: request } }]);
  });

  test('returns the message read from the row the function answers with', async () => {
    const result = await createSupabaseDice(fakeApi({ data: row }).api).roll(request);
    expect(result).toMatchObject({
      ok: true,
      value: { id: 'r1', total: 9, animSeed: 7, dice: [{ value: 9 }] },
    });
  });

  test('does not trust an answer that is not a roll', async () => {
    for (const data of [{ ...row, total: 10 }, { id: 'x' }, null, 'ok']) {
      expect(await createSupabaseDice(fakeApi({ data }).api).roll(request)).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test.each([
    'invalid_request',
    'invalid_spec',
    'not_member',
    'conflict',
    'rate_limited',
    'campaign_full',
  ])('maps the code %s the function answers with', async (code) => {
    const { api } = fakeApi({ error: httpError({ error: code }) });
    expect(await createSupabaseDice(api).roll(request)).toStrictEqual({ ok: false, error: code });
  });

  test.each([
    ['a code it does not know', httpError({ error: 'unauthorized' })],
    ['a body that was too big', httpError({ error: 'payload_too_large' })],
    ['a body that is not an object', httpError('boom')],
    ['a null body', httpError(null)],
    ['a body without code', httpError({})],
    [
      'a body that is not JSON',
      httpError(null, async () => {
        throw new SyntaxError('x');
      }),
    ],
    ['an http error without a response', { name: 'FunctionsHttpError' }],
    ['an http error whose context cannot be read', { name: 'FunctionsHttpError', context: {} }],
    [
      'a relay error',
      { name: 'FunctionsRelayError', context: { json: async () => ({ error: 'not_member' }) } },
    ],
    ['an error that is not an object', 'boom'],
    ['a null error', { name: undefined }],
  ])('is unknown for %s', async (_name, error) => {
    expect(await createSupabaseDice(fakeApi({ error }).api).roll(request)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('is a network error when there is no connection, returned or thrown', async () => {
    const network = { ok: false, error: 'network' };
    const returned = fakeApi({ error: { name: 'FunctionsFetchError', message: 'Failed to send' } });
    expect(await createSupabaseDice(returned.api).roll(request)).toStrictEqual(network);
    const thrown = fakeApi({ throws: new TypeError('Failed to fetch') });
    expect(await createSupabaseDice(thrown.api).roll(request)).toStrictEqual(network);
    const typed = fakeApi({ error: new TypeError('Failed to fetch') });
    expect(await createSupabaseDice(typed.api).roll(request)).toStrictEqual(network);
  });

  test('is unknown when something unexpected is thrown', async () => {
    const { api } = fakeApi({ throws: new Error('boom') });
    expect(await createSupabaseDice(api).roll(request)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('exportMine', () => {
  test('reads every row the function returns', async () => {
    const { api, calls } = fakeApi({}, { data: [row, { ...row, id: 'r2' }] });
    const result = await createSupabaseDice(api).exportMine();
    expect(result.ok && result.value.map((message) => message.id)).toStrictEqual(['r1', 'r2']);
    expect(calls).toStrictEqual([{ rpc: 'export_rolls' }]);
  });

  test('is an empty list when there are none', async () => {
    expect(await createSupabaseDice(fakeApi({}, { data: [] }).api).exportMine()).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('refuses the whole export if one row cannot be read', async () => {
    const { api } = fakeApi({}, { data: [row, { ...row, total: 1 }] });
    expect(await createSupabaseDice(api).exportMine()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test.each([
    ['not a list', { data: { rows: [] } }],
    ['nothing', { data: null }],
    ['an error', { error: { code: '42501' } }],
  ])('is unknown with %s', async (_name, rpc) => {
    expect(await createSupabaseDice(fakeApi({}, rpc).api).exportMine()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('is a network error when the call fails to connect', async () => {
    const { api } = fakeApi({}, { throws: new TypeError('Failed to fetch') });
    expect(await createSupabaseDice(api).exportMine()).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

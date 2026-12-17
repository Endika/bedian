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
  salt: null,
  source: 'server',
  request_key: KEY,
  created_at: '2026-12-14T10:00:00+00:00',
};

type Reply = { data?: unknown; error?: unknown } | { throws: unknown };

function fakeApi(invoke: Reply, rpc: Reply = { data: [] }, table: Reply = { data: null }) {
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
    rpc(fn: string, args?: unknown) {
      calls.push(args === undefined ? { rpc: fn } : { rpc: fn, args });
      return settle(rpc);
    },
    from: ((name: 'roll_secrets' | 'rolls') => ({
      select: (columns: '*') => ({
        eq: (column: string, value: string) => ({
          maybeSingle() {
            calls.push({ from: name, columns, column, value });
            return settle(table);
          },
          order: (by: string, options: unknown) => ({
            limit(count: number) {
              calls.push({ from: name, columns, column, value, by, options, count });
              return settle(table);
            },
          }),
        }),
      }),
    })) as SupabaseDiceApi['from'],
  };
  return { api, calls };
}

const httpError = (body: unknown, json = async () => body) => ({
  name: 'FunctionsHttpError',
  context: { json },
});

const request = {
  campaignId: CAMPAIGN,
  spec: '1d20',
  purpose: '',
  requestKey: KEY,
  visibility: 'public' as const,
};

describe('roll', () => {
  test('asks for the visibility it was given, which the server then checks', async () => {
    for (const visibility of ['public', 'gm', 'self'] as const) {
      const { api, calls } = fakeApi({ data: row });
      await createSupabaseDice(api).roll({ ...request, visibility });
      expect(calls).toStrictEqual([
        { name: 'roll', options: { body: { ...request, visibility } } },
      ]);
    }
  });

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

  test('sends the faces of a physical roll with its source, and only then', async () => {
    const { api, calls } = fakeApi({ data: row });
    await createSupabaseDice(api).roll({ ...request, faces: [4, 5] });
    expect(calls).toStrictEqual([
      { name: 'roll', options: { body: { ...request, source: 'physical', faces: [4, 5] } } },
    ]);
  });

  test('returns the message read from the row the function answers with', async () => {
    const result = await createSupabaseDice(fakeApi({ data: row }).api).roll(request);
    expect(result).toMatchObject({
      ok: true,
      value: { id: 'r1', animSeed: 7, result: { total: 9, dice: [{ value: 9 }] } },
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
    'physical_disabled',
    'wrong_dice_count',
    'face_out_of_range',
    'not_member',
    'forbidden',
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

const HASH = 'a'.repeat(64);
const SALT = 'b'.repeat(64);
const sealedRow = { ...row, visibility: 'gm', commitment: HASH, outcome: null, total: null };
const secretRow = {
  roll_id: 'r1',
  outcome: row.outcome,
  outcome_text:
    '{"dice":[{"term":0,"sides":20,"value":9,"discarded":false}],"total":9,"success":null,"hit":null}',
  total: 9,
  success: null,
  salt: SALT,
  created_at: '2026-12-14T10:00:00+00:00',
};

describe('reveal', () => {
  test('calls the roll function with the action and the id, and reads the revealed row', async () => {
    const revealed = { ...sealedRow, outcome: row.outcome, total: 9, salt: SALT };
    const { api, calls } = fakeApi({ data: revealed });
    const result = await createSupabaseDice(api).reveal('r1');
    expect(calls).toStrictEqual([
      { name: 'roll', options: { body: { action: 'reveal', rollId: 'r1' } } },
    ]);
    expect(result).toMatchObject({
      ok: true,
      value: { id: 'r1', salt: SALT, result: { total: 9 } },
    });
  });

  test('reads a sealed roll too, and refuses an answer that is not a roll', async () => {
    const sealed = await createSupabaseDice(fakeApi({ data: sealedRow }).api).reveal('r1');
    expect(sealed).toMatchObject({ ok: true, value: { result: null, commitment: HASH } });
    expect(await createSupabaseDice(fakeApi({ data: { id: 'x' } }).api).reveal('r1')).toStrictEqual(
      {
        ok: false,
        error: 'unknown',
      },
    );
  });

  test('maps the refusal of the function', async () => {
    const forbidden = fakeApi({ error: httpError({ error: 'forbidden' }) });
    expect(await createSupabaseDice(forbidden.api).reveal('r1')).toStrictEqual({
      ok: false,
      error: 'forbidden',
    });
    const offline = fakeApi({ throws: new TypeError('Failed to fetch') });
    expect(await createSupabaseDice(offline.api).reveal('r1')).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('readSecret', () => {
  test('reads the row of that roll from the table, which only lets through what the person may read', async () => {
    const { api, calls } = fakeApi({}, undefined, { data: secretRow });
    expect(await createSupabaseDice(api).readSecret('r1')).toStrictEqual({
      ok: true,
      value: { rollId: 'r1', result: row.outcome, salt: SALT },
    });
    expect(calls).toStrictEqual([
      { from: 'roll_secrets', columns: '*', column: 'roll_id', value: 'r1' },
    ]);
  });

  test('is null when the person may not read it, or there is none', async () => {
    expect(
      await createSupabaseDice(fakeApi({}, undefined, { data: null }).api).readSecret('r1'),
    ).toStrictEqual({ ok: true, value: null });
  });

  test('refuses a row that is not a secret, and passes on a failure', async () => {
    const odd = fakeApi({}, undefined, { data: { ...secretRow, total: 10 } });
    expect(await createSupabaseDice(odd.api).readSecret('r1')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const failed = fakeApi({}, undefined, { error: { code: '42501' } });
    expect(await createSupabaseDice(failed.api).readSecret('r1')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const offline = fakeApi({}, undefined, { throws: new TypeError('Failed to fetch') });
    expect(await createSupabaseDice(offline.api).readSecret('r1')).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('exportSecretsMine', () => {
  test('reads every secret the function returns', async () => {
    const { api, calls } = fakeApi({}, { data: [secretRow, { ...secretRow, roll_id: 'r2' }] });
    const result = await createSupabaseDice(api).exportSecretsMine();
    expect(result.ok && result.value.map((secret) => secret.rollId)).toStrictEqual(['r1', 'r2']);
    expect(calls).toStrictEqual([{ rpc: 'export_roll_secrets' }]);
  });

  test('refuses the whole export if one row cannot be read, and says unknown for no list', async () => {
    const bad = fakeApi({}, { data: [secretRow, { ...secretRow, salt: 'x' }] });
    expect(await createSupabaseDice(bad.api).exportSecretsMine()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const none = fakeApi({}, { data: null });
    expect(await createSupabaseDice(none.api).exportSecretsMine()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('exportMine with hidden rolls', () => {
  test('reads sealed rows too', async () => {
    const { api } = fakeApi({}, { data: [sealedRow] });
    const result = await createSupabaseDice(api).exportMine();
    expect(result.ok && result.value[0]?.result).toBeNull();
  });
});

describe('tableDieColors', () => {
  const USER = 'a0000000-0000-4000-8000-0000000000aa';

  test('asks the table for the colours its people chose, by user', async () => {
    const { api, calls } = fakeApi(
      {},
      {
        data: [
          { user_id: USER, die_color: 'azure' },
          { user_id: 'b', die_color: null },
          { user_id: 'c', die_color: 'rose' },
        ],
      },
    );
    expect(await createSupabaseDice(api).tableDieColors(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: { [USER]: 'azure', c: 'rose' },
    });
    expect(calls).toStrictEqual([{ rpc: 'table_die_colors', args: { p_campaign: CAMPAIGN } }]);
  });

  test('is an empty palette for a table where nobody chose, and unknown for a malformed list', async () => {
    const none = fakeApi({}, { data: [] });
    expect(await createSupabaseDice(none.api).tableDieColors(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: {},
    });
    const bad = fakeApi({}, { data: [{ user_id: USER, die_color: 3 }] });
    expect(await createSupabaseDice(bad.api).tableDieColors(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const nothing = fakeApi({}, { data: null });
    expect(await createSupabaseDice(nothing.api).tableDieColors(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('passes on a failure and a lost connection', async () => {
    const failed = fakeApi({}, { error: { code: '42501' } });
    expect(await createSupabaseDice(failed.api).tableDieColors(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const offline = fakeApi({}, { throws: new TypeError('Failed to fetch') });
    expect(await createSupabaseDice(offline.api).tableDieColors(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });

  test('a failure it can name is passed on by its name, not as unknown', async () => {
    const failed = fakeApi({}, { error: httpError({ error: 'rate_limited' }) });
    expect(await createSupabaseDice(failed.api).tableDieColors(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'rate_limited',
    });
  });

  test.each([{ code: 'PGRST202' }, { status: 404 }])(
    'an old database without the call is an empty palette, asked only once (%o)',
    async (error) => {
      const old = fakeApi({}, { error });
      const dice = createSupabaseDice(old.api);
      expect(await dice.tableDieColors(CAMPAIGN)).toStrictEqual({ ok: true, value: {} });
      expect(await dice.tableDieColors(CAMPAIGN)).toStrictEqual({ ok: true, value: {} });
      expect(old.calls).toHaveLength(1);
    },
  );

  test('other errors, even a null or a text one, are asked again', async () => {
    const odd = fakeApi({}, { error: 'boom' });
    const dice = createSupabaseDice(odd.api);
    await dice.tableDieColors(CAMPAIGN);
    await dice.tableDieColors(CAMPAIGN);
    expect(odd.calls).toHaveLength(2);
  });
});

describe('listTable', () => {
  test('asks for the newest rolls of the table, which only lets through what the person may read', async () => {
    const { api, calls } = fakeApi({}, undefined, { data: [row, { ...row, id: 'r2' }] });
    const result = await createSupabaseDice(api).listTable(CAMPAIGN);
    expect(result.ok && result.value.map((roll) => roll.id)).toStrictEqual(['r1', 'r2']);
    expect(calls).toStrictEqual([
      {
        from: 'rolls',
        columns: '*',
        column: 'campaign_id',
        value: CAMPAIGN,
        by: 'created_at',
        options: { ascending: false },
        count: 50,
      },
    ]);
  });

  test('refuses the whole list if one row cannot be read, and says unknown for no list', async () => {
    const bad = fakeApi({}, undefined, { data: [row, { ...row, total: 10 }] });
    expect(await createSupabaseDice(bad.api).listTable(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const none = fakeApi({}, undefined, { data: null });
    expect(await createSupabaseDice(none.api).listTable(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('passes on a failure and a lost connection', async () => {
    const failed = fakeApi({}, undefined, { error: { code: '42501' } });
    expect(await createSupabaseDice(failed.api).listTable(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const offline = fakeApi({}, undefined, { throws: new TypeError('Failed to fetch') });
    expect(await createSupabaseDice(offline.api).listTable(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

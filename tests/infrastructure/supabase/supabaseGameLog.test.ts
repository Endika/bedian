import { describe, expect, test } from 'vitest';
import {
  createSupabaseGameLog,
  type SupabaseGameLogApi,
} from '../../../src/infrastructure/supabase/supabaseGameLog';

const row = (seq: number, over: Record<string, unknown> = {}) => ({
  seq,
  actor_kind: 'person',
  actor_user_id: 'u1',
  actor_seat_id: null,
  kind: 'message',
  visibility: 'all',
  body: { style: 'ooc', text: `m${seq}` },
  created_at: '2027-01-01T00:00:00Z',
  ...over,
});

type Reply = { data?: unknown; error?: unknown } | { throws: unknown };

function fakeApi(replies: { invoke?: Reply; rpc?: Reply; table?: Reply } = {}) {
  const calls: unknown[] = [];
  const settle = async (reply: Reply = { data: null }) => {
    if ('throws' in reply) throw reply.throws;
    return { data: reply.data ?? null, error: reply.error ?? null };
  };
  const query = (steps: unknown[]) => {
    const chain = {
      eq: (column: string, value: unknown) => query([...steps, ['eq', column, value]]),
      lt: (column: string, value: unknown) => query([...steps, ['lt', column, value]]),
      gt: (column: string, value: unknown) => query([...steps, ['gt', column, value]]),
      order: (column: string, options: unknown) => ({
        limit(count: number) {
          calls.push({ steps: [...steps, ['order', column, options]], limit: count });
          return settle(replies.table);
        },
      }),
    };
    return chain;
  };
  const api = {
    functions: {
      invoke(name: string, options: unknown) {
        calls.push({ name, options });
        return settle(replies.invoke);
      },
    },
    rpc(fn: string) {
      calls.push({ rpc: fn });
      return settle(replies.rpc);
    },
    from(table: string) {
      return {
        select: (columns: string) => query([['from', table, columns]]),
      };
    },
  } as unknown as SupabaseGameLogApi;
  return { api, calls };
}

const COLUMNS = 'seq, actor_kind, actor_user_id, actor_seat_id, kind, visibility, body, created_at';

describe('say', () => {
  const request = { campaignId: 'c1', requestKey: 'k1', style: 'speech', text: 'Hola' } as const;

  test('posts to the table function and reads the event it answers with', async () => {
    const { api, calls } = fakeApi({
      invoke: { data: row(1, { body: { style: 'speech', text: 'Hola' } }) },
    });
    const reply = await createSupabaseGameLog(api).say(request);
    expect(reply.ok && reply.value.content).toStrictEqual({
      kind: 'message',
      style: 'speech',
      text: 'Hola',
    });
    expect(calls).toStrictEqual([{ name: 'table', options: { body: request } }]);
  });

  test('sends the token that speaks only when there is one', async () => {
    const { api, calls } = fakeApi({
      invoke: { data: row(1, { body: { style: 'speech', text: 'Hola' } }) },
    });
    const tokenId = 'c0000000-0000-4000-8000-000000000001';
    await createSupabaseGameLog(api).say({ ...request, tokenId });
    expect(calls).toStrictEqual([{ name: 'table', options: { body: { ...request, tokenId } } }]);
  });

  test('is unknown when the answer is not an event', async () => {
    expect(
      await createSupabaseGameLog(fakeApi({ invoke: { data: { seq: 1 } } }).api).say(request),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('reads the code the function refuses with', async () => {
    const context = new Response('{"error":"rate_limited"}', { status: 429 });
    const error = Object.assign(new Error('x'), { name: 'FunctionsHttpError', context });
    expect(
      await createSupabaseGameLog(fakeApi({ invoke: { error } }).api).say(request),
    ).toStrictEqual({
      ok: false,
      error: 'rate_limited',
    });
  });

  test('is network when the request never arrives, thrown or answered', async () => {
    const down = new TypeError('Failed to fetch');
    expect(
      await createSupabaseGameLog(fakeApi({ invoke: { throws: down } }).api).say(request),
    ).toStrictEqual({
      ok: false,
      error: 'network',
    });
    expect(
      await createSupabaseGameLog(fakeApi({ invoke: { error: down } }).api).say(request),
    ).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('latest and older', () => {
  test('asks for the newest page of the table and gives it oldest first', async () => {
    const { api, calls } = fakeApi({ table: { data: [row(3), row(2)] } });
    const reply = await createSupabaseGameLog(api).latest('c1');
    expect(reply.ok && reply.value.events.map((event) => event.seq)).toStrictEqual([2, 3]);
    expect(reply.ok && [reply.value.older, reply.value.newest]).toStrictEqual([null, 3]);
    expect(calls).toStrictEqual([
      {
        steps: [
          ['from', 'game_events', COLUMNS],
          ['eq', 'campaign_id', 'c1'],
          ['order', 'seq', { ascending: false }],
        ],
        limit: 50,
      },
    ]);
  });

  test('offers older events only when the page is full, from its oldest row', async () => {
    const full = Array.from({ length: 50 }, (_, index) => row(100 - index));
    const reply = await createSupabaseGameLog(fakeApi({ table: { data: full } }).api).latest('c1');
    expect(reply.ok && [reply.value.older, reply.value.newest]).toStrictEqual([51, 100]);
    const short = await createSupabaseGameLog(
      fakeApi({ table: { data: full.slice(1) } }).api,
    ).latest('c1');
    expect(short.ok && short.value.older).toBeNull();
  });

  test('a full page of unknown kinds still moves the cursor', async () => {
    const full = Array.from({ length: 50 }, (_, index) =>
      row(100 - index, { kind: 'move', body: {} }),
    );
    const reply = await createSupabaseGameLog(fakeApi({ table: { data: full } }).api).latest('c1');
    expect(reply.ok && [reply.value.events.length, reply.value.older]).toStrictEqual([0, 51]);
  });

  test('older asks for the events before a number', async () => {
    const { api, calls } = fakeApi({ table: { data: [] } });
    const reply = await createSupabaseGameLog(api).older('c1', 40);
    expect(reply).toStrictEqual({ ok: true, value: { events: [], older: null, newest: null } });
    expect(calls).toStrictEqual([
      {
        steps: [
          ['from', 'game_events', COLUMNS],
          ['eq', 'campaign_id', 'c1'],
          ['lt', 'seq', 40],
          ['order', 'seq', { ascending: false }],
        ],
        limit: 50,
      },
    ]);
  });

  test.each([
    ['unreadable rows', { data: [{ seq: 'x' }] }, 'unknown'],
    ['no list', { data: {} }, 'unknown'],
    ['a refusal', { error: { code: '42501' } }, 'unknown'],
    ['a record that is not there yet (function)', { error: { code: 'PGRST202' } }, 'not_ready'],
    ['a record that is not there yet (table, cache)', { error: { code: 'PGRST205' } }, 'not_ready'],
    ['a record that is not there yet (table)', { error: { code: '42P01' } }, 'not_ready'],
    ['a lost connection', { error: new TypeError('x') }, 'network'],
    ['a throw', { throws: new TypeError('x') }, 'network'],
  ])('is %s', async (_name, table, error) => {
    expect(await createSupabaseGameLog(fakeApi({ table } as never).api).latest('c1')).toStrictEqual(
      {
        ok: false,
        error,
      },
    );
  });
});

describe('newer', () => {
  test('asks for what came after a number, oldest first, and gives the newest seen', async () => {
    const { api, calls } = fakeApi({
      table: { data: [row(5), row(6, { kind: 'move', body: {} })] },
    });
    const reply = await createSupabaseGameLog(api).newer('c1', 4);
    expect(reply.ok && reply.value.events.map((event) => event.seq)).toStrictEqual([5]);
    expect(reply.ok && reply.value.newest).toBe(6);
    expect(calls).toStrictEqual([
      {
        steps: [
          ['from', 'game_events', COLUMNS],
          ['eq', 'campaign_id', 'c1'],
          ['gt', 'seq', 4],
          ['order', 'seq', { ascending: true }],
        ],
        limit: 200,
      },
    ]);
  });

  test('keeps the number when nothing is new', async () => {
    const reply = await createSupabaseGameLog(fakeApi({ table: { data: [] } }).api).newer('c1', 4);
    expect(reply).toStrictEqual({ ok: true, value: { events: [], newest: 4 } });
  });

  test.each([
    ['unreadable rows', { data: [{ seq: 'x' }] }, 'unknown'],
    ['a failure', { error: new TypeError('x') }, 'network'],
    ['a record that is not there yet', { error: { code: '42P01' } }, 'not_ready'],
  ])('is %s', async (_name, table, error) => {
    expect(
      await createSupabaseGameLog(fakeApi({ table } as never).api).newer('c1', 4),
    ).toStrictEqual({
      ok: false,
      error,
    });
  });
});

describe.each([
  ['exportMine', 'export_game_events'],
  ['exportSessions', 'export_game_sessions'],
  ['exportWear', 'export_character_wear'],
] as const)('%s', (method, fn) => {
  test('returns the rows as stored', async () => {
    const { api, calls } = fakeApi({ rpc: { data: [{ seq: 1 }] } });
    expect(await createSupabaseGameLog(api)[method]()).toStrictEqual({
      ok: true,
      value: [{ seq: 1 }],
    });
    expect(calls).toStrictEqual([{ rpc: fn }]);
  });

  test.each([
    ['null', null],
    ['an object', {}],
    ['a row that is not an object', [1]],
    ['a null row', [null]],
  ])('is unknown when the answer is %s', async (_name, data) => {
    expect(await createSupabaseGameLog(fakeApi({ rpc: { data } }).api)[method]()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test.each(['PGRST202', '42P01'])(
    'is an empty list, not a failure, while the migration is not live (%s)',
    async (code) => {
      expect(
        await createSupabaseGameLog(fakeApi({ rpc: { error: { code } } }).api)[method](),
      ).toStrictEqual({ ok: true, value: [] });
    },
  );

  test('is network when the request fails, and unknown when the database refuses', async () => {
    expect(
      await createSupabaseGameLog(fakeApi({ rpc: { throws: new TypeError('x') } }).api)[method](),
    ).toStrictEqual({ ok: false, error: 'network' });
    expect(
      await createSupabaseGameLog(fakeApi({ rpc: { error: { code: '42501' } } }).api)[method](),
    ).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test('is a failure when the database refuses, whatever rows came with the refusal', async () => {
    expect(
      await createSupabaseGameLog(
        fakeApi({ rpc: { data: [{ seq: 1 }], error: { code: '42501' } } }).api,
      )[method](),
    ).toStrictEqual({ ok: false, error: 'unknown' });
  });
});

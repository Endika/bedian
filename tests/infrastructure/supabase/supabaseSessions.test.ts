import { describe, expect, test } from 'vitest';
import {
  createSupabaseSessions,
  type SupabaseSessionsApi,
} from '../../../src/infrastructure/supabase/supabaseSessions';

const row = (number: number, ended: string | null = null) => ({
  id: `s${number}`,
  number,
  started_at: '2026-12-19T20:00:00Z',
  ended_at: ended,
});
const session = (number: number, endedAt: string | null = null) => ({
  id: `s${number}`,
  number,
  startedAt: '2026-12-19T20:00:00Z',
  endedAt,
});

type Reply = { data?: unknown; error?: unknown } | { throws: unknown };

function fakeApi(reply: Reply = { data: null }) {
  const calls: unknown[] = [];
  const settle = async () => {
    if ('throws' in reply) throw reply.throws;
    return { data: reply.data ?? null, error: reply.error ?? null };
  };
  const api = {
    rpc(fn: string, args: unknown) {
      calls.push({ rpc: fn, args });
      return settle();
    },
    from(table: string) {
      return {
        select: (columns: string) => ({
          eq: (column: string, value: string) => ({
            order(by: string, options: unknown) {
              calls.push({ table, columns, column, value, by, options });
              return settle();
            },
          }),
        }),
      };
    },
  } as unknown as SupabaseSessionsApi;
  return { api, calls };
}

describe('list', () => {
  test('reads the granted columns of the sessions of the campaign, oldest first', async () => {
    const { api, calls } = fakeApi({ data: [row(1, '2026-12-19T22:00:00Z'), row(2)] });
    expect(await createSupabaseSessions(api).list('c1')).toStrictEqual({
      ok: true,
      value: [session(1, '2026-12-19T22:00:00Z'), session(2)],
    });
    expect(calls).toStrictEqual([
      {
        table: 'game_sessions',
        columns: 'id, number, started_at, ended_at',
        column: 'campaign_id',
        value: 'c1',
        by: 'number',
        options: { ascending: true },
      },
    ]);
  });

  test('is an empty list for a table that has had none', async () => {
    expect(await createSupabaseSessions(fakeApi({ data: [] }).api).list('c1')).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test.each([
    ['null', null],
    ['an object', {}],
    ['a row that is not a session', [row(1), { number: 2 }]],
  ])('is unknown when the answer is %s', async (_name, data) => {
    expect(await createSupabaseSessions(fakeApi({ data }).api).list('c1')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test.each([
    ['PGRST202', 'not_ready'],
    ['PGRST205', 'not_ready'],
    ['42P01', 'not_ready'],
    ['42501', 'forbidden'],
    ['XX000', 'unknown'],
  ])('reads the code %s of the database as %s', async (code, error) => {
    expect(await createSupabaseSessions(fakeApi({ error: { code } }).api).list('c1')).toStrictEqual(
      { ok: false, error },
    );
  });

  test('is a failure when the database refuses, whatever rows came with the refusal', async () => {
    expect(
      await createSupabaseSessions(fakeApi({ data: [row(1)], error: { code: '42501' } }).api).list(
        'c1',
      ),
    ).toStrictEqual({ ok: false, error: 'forbidden' });
  });
});

describe.each([
  ['start', 'session_start'],
  ['end', 'session_end'],
] as const)('%s', (method, fn) => {
  const answer = { changed: true, session: { ...row(2), campaign_id: 'c1', from_seq: 9 } };

  test(`calls ${fn} with the campaign and reads the answer`, async () => {
    const { api, calls } = fakeApi({ data: answer });
    expect(await createSupabaseSessions(api)[method]('c1')).toStrictEqual({
      ok: true,
      value: { changed: true, session: session(2) },
    });
    expect(calls).toStrictEqual([{ rpc: fn, args: { p_campaign: 'c1' } }]);
  });

  test('reads «nothing changed» and a missing session', async () => {
    expect(
      await createSupabaseSessions(fakeApi({ data: { changed: false, session: null } }).api)[
        method
      ]('c1'),
    ).toStrictEqual({ ok: true, value: { changed: false, session: null } });
  });

  test.each([
    ['null', null],
    ['text', 'x'],
    ['a flag that is not a boolean', { changed: 1, session: null }],
    ['no session field', { changed: true }],
    ['a session that is not one', { changed: true, session: { id: 's' } }],
  ])('is unknown when the answer is %s', async (_name, data) => {
    expect(await createSupabaseSessions(fakeApi({ data }).api)[method]('c1')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test.each([
    ['42501', 'forbidden'],
    ['PGRST202', 'not_ready'],
    ['XX000', 'unknown'],
  ])('reads the code %s as %s', async (code, error) => {
    expect(
      await createSupabaseSessions(fakeApi({ error: { code } }).api)[method]('c1'),
    ).toStrictEqual({ ok: false, error });
  });

  test('is network when the request fails to leave, and unknown for anything else that is thrown', async () => {
    expect(
      await createSupabaseSessions(fakeApi({ throws: new TypeError('x') }).api)[method]('c1'),
    ).toStrictEqual({ ok: false, error: 'network' });
    expect(await createSupabaseSessions(fakeApi({ throws: null }).api)[method]('c1')).toStrictEqual(
      { ok: false, error: 'unknown' },
    );
    expect(
      await createSupabaseSessions(fakeApi({ throws: { code: '42501' } }).api)[method]('c1'),
    ).toStrictEqual({ ok: false, error: 'forbidden' });
  });
});

test('a failure of the request to the table is network too', async () => {
  expect(
    await createSupabaseSessions(fakeApi({ throws: new TypeError('x') }).api).list('c1'),
  ).toStrictEqual({ ok: false, error: 'network' });
});

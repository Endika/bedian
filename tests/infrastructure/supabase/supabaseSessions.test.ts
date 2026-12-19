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
  summary: null,
  summary_state: ended === null ? 'none' : 'pending',
  summary_error: null,
  summary_by_hand: false,
});
const session = (number: number, endedAt: string | null = null) => ({
  id: `s${number}`,
  number,
  startedAt: '2026-12-19T20:00:00Z',
  endedAt,
  summary: null,
  summaryState: endedAt === null ? 'none' : 'pending',
  summaryReason: null,
  summaryByHand: false,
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
    functions: {
      invoke(name: string, options: unknown) {
        calls.push({ invoke: name, options });
        return settle();
      },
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
        columns:
          'id, number, started_at, ended_at, summary, summary_state, summary_error, summary_by_hand',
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
    ['42703', 'not_ready'],
    ['42501', 'forbidden'],
    ['22023', 'invalid'],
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

describe('summarise', () => {
  test('asks the gm function to summarise the session and reads what it came to', async () => {
    const { api, calls } = fakeApi({ data: { status: 'ready', other: 1 } });
    expect(await createSupabaseSessions(api).summarise('c1', 3, true)).toStrictEqual({
      ok: true,
      value: 'ready',
    });
    expect(calls).toStrictEqual([
      {
        invoke: 'gm',
        options: {
          body: { action: 'summarise-session', campaignId: 'c1', number: 3, retry: true },
        },
      },
    ]);
  });

  test.each(['ready', 'empty', 'failed', 'busy', 'by_hand', 'settled', 'open'])(
    'reads %s',
    async (status) => {
      expect(
        await createSupabaseSessions(fakeApi({ data: { status } }).api).summarise('c', 1, false),
      ).toStrictEqual({
        ok: true,
        value: status,
      });
    },
  );

  test.each([
    ['null', null],
    ['text', 'ready'],
    ['no status', {}],
    ['a status it does not know', { status: 'later' }],
  ])('is unknown when the answer is %s', async (_name, data) => {
    expect(
      await createSupabaseSessions(fakeApi({ data }).api).summarise('c', 1, false),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('reads the code the function answers with', async () => {
    const error = {
      name: 'FunctionsHttpError',
      context: { status: 404, json: async () => ({ error: 'not_found' }) },
    };
    expect(
      await createSupabaseSessions(fakeApi({ error }).api).summarise('c', 1, false),
    ).toStrictEqual({
      ok: false,
      error: 'not_found',
    });
  });

  test('is network when the request fails to leave', async () => {
    expect(
      await createSupabaseSessions(fakeApi({ throws: new TypeError('x') }).api).summarise(
        'c',
        1,
        false,
      ),
    ).toStrictEqual({ ok: false, error: 'network' });
  });
});

describe('gmSummary', () => {
  test('asks for the summary of the game master by name and gives its text', async () => {
    const { api, calls } = fakeApi({ data: 'Secreto.' });
    expect(await createSupabaseSessions(api).gmSummary('c1', 2)).toStrictEqual({
      ok: true,
      value: 'Secreto.',
    });
    expect(calls).toStrictEqual([
      { rpc: 'game_session_gm_summary', args: { p_campaign: 'c1', p_number: 2 } },
    ]);
  });

  test('gives null when there is none yet', async () => {
    expect(
      await createSupabaseSessions(fakeApi({ data: null }).api).gmSummary('c1', 2),
    ).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('is unknown when the answer is not text', async () => {
    expect(await createSupabaseSessions(fakeApi({ data: 4 }).api).gmSummary('c1', 2)).toStrictEqual(
      {
        ok: false,
        error: 'unknown',
      },
    );
  });

  test('reads the code of the database', async () => {
    expect(
      await createSupabaseSessions(fakeApi({ error: { code: '42501' } }).api).gmSummary('c1', 2),
    ).toStrictEqual({ ok: false, error: 'forbidden' });
  });
});

describe('editSummary', () => {
  const answer = {
    ...row(2, '2026-12-19T22:00:00Z'),
    summary: 'A mano',
    summary_state: 'ready',
    summary_by_hand: true,
  };

  test('writes both texts and reads the session back', async () => {
    const { api, calls } = fakeApi({ data: answer });
    expect(
      await createSupabaseSessions(api).editSummary('c1', 2, {
        summary: 'A mano',
        summaryGm: 'Secreto',
      }),
    ).toStrictEqual({
      ok: true,
      value: {
        ...session(2, '2026-12-19T22:00:00Z'),
        summary: 'A mano',
        summaryState: 'ready',
        summaryByHand: true,
      },
    });
    expect(calls).toStrictEqual([
      {
        rpc: 'session_summary_edit',
        args: { p_campaign: 'c1', p_number: 2, p_summary: 'A mano', p_summary_gm: 'Secreto' },
      },
    ]);
  });

  test('is unknown when the answer is not a session', async () => {
    expect(
      await createSupabaseSessions(fakeApi({ data: 'x' }).api).editSummary('c1', 2, {
        summary: 'a',
        summaryGm: 'b',
      }),
    ).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test.each([
    ['42501', 'forbidden'],
    ['22023', 'invalid'],
  ])('reads the code %s as %s', async (code, error) => {
    expect(
      await createSupabaseSessions(fakeApi({ error: { code } }).api).editSummary('c1', 2, {
        summary: 'a',
        summaryGm: 'b',
      }),
    ).toStrictEqual({ ok: false, error });
  });
});

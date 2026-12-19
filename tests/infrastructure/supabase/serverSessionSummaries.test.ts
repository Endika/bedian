import { describe, expect, test } from 'vitest';
import {
  createServerSessionLines,
  createServerSessionSummaries,
  type ServerSessionApi,
} from '../../../src/infrastructure/supabase/serverSessionSummaries';

const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
const LEASE = '22222222-2222-4222-8222-222222222222';

type Call = { fn: string; args: unknown };

function fakeApi(answer: unknown, error: { code?: string } | null = null) {
  const calls: Call[] = [];
  const api: ServerSessionApi = {
    rpc: ((fn: string, args: unknown) => {
      calls.push({ fn, args });
      return Promise.resolve({ data: answer, error });
    }) as ServerSessionApi['rpc'],
  };
  return { api, calls };
}

describe('claim', () => {
  test('asks for the work and reads the lease and the stretch', async () => {
    const { api, calls } = fakeApi({
      status: 'claimed',
      lease_id: LEASE,
      number: 2,
      from_seq: 5,
      to_seq: 40,
    });
    expect(await createServerSessionSummaries(api).claim(CAMPAIGN, 2, 150, true)).toStrictEqual({
      status: 'claimed',
      claim: { leaseId: LEASE, fromSeq: 5, toSeq: 40 },
    });
    expect(calls).toStrictEqual([
      {
        fn: 'claim_session_summary',
        args: { p_campaign: CAMPAIGN, p_number: 2, p_lease_seconds: 150, p_retry: true },
      },
    ]);
  });

  test.each(['busy', 'by_hand', 'settled', 'open', 'missing'])('reads %s', async (status) => {
    const { api } = fakeApi({ status });
    expect(await createServerSessionSummaries(api).claim(CAMPAIGN, 2, 150, false)).toStrictEqual({
      status,
    });
  });

  test.each([
    ['an answer that is not an object', 'x'],
    ['null', null],
    ['a status it does not know', { status: 'later' }],
    ['no status', {}],
    ['a claim with no lease', { status: 'claimed', from_seq: 1, to_seq: 2 }],
    [
      'a claim with a lease that is not an id',
      { status: 'claimed', lease_id: 'x', from_seq: 1, to_seq: 2 },
    ],
    ['a claim with no start', { status: 'claimed', lease_id: LEASE, to_seq: 2 }],
    ['a claim with no end', { status: 'claimed', lease_id: LEASE, from_seq: 1 }],
  ])('refuses %s', async (_, answer) => {
    const { api } = fakeApi(answer);
    await expect(createServerSessionSummaries(api).claim(CAMPAIGN, 2, 150, false)).rejects.toThrow(
      'session summary call failed',
    );
  });

  test('a database error is a failure', async () => {
    const { api } = fakeApi(null, { code: '22023' });
    await expect(createServerSessionSummaries(api).claim(CAMPAIGN, 2, 150, false)).rejects.toThrow(
      'session summary call failed',
    );
  });
});

describe('finish and fail', () => {
  test('finish stores both texts and reads the state', async () => {
    const { api, calls } = fakeApi('ready');
    expect(
      await createServerSessionSummaries(api).finish(CAMPAIGN, 2, LEASE, {
        summary: 'a',
        summaryGm: null,
      }),
    ).toBe('ready');
    expect(calls).toStrictEqual([
      {
        fn: 'finish_session_summary',
        args: {
          p_campaign: CAMPAIGN,
          p_number: 2,
          p_lease: LEASE,
          p_summary: 'a',
          p_summary_gm: null,
        },
      },
    ]);
  });

  test('finish reads empty, and null when the lease is lost', async () => {
    const texts = { summary: null, summaryGm: null };
    expect(
      await createServerSessionSummaries(fakeApi('empty').api).finish(CAMPAIGN, 2, LEASE, texts),
    ).toBe('empty');
    expect(
      await createServerSessionSummaries(fakeApi(null).api).finish(CAMPAIGN, 2, LEASE, texts),
    ).toBeNull();
  });

  test.each(['failed', 7, {}])('finish refuses the state %j', async (state) => {
    const { api } = fakeApi(state);
    await expect(
      createServerSessionSummaries(api).finish(CAMPAIGN, 2, LEASE, {
        summary: 'a',
        summaryGm: 'b',
      }),
    ).rejects.toThrow('session summary call failed');
  });

  test('finish fails with the database', async () => {
    const { api } = fakeApi(null, { code: '23514' });
    await expect(
      createServerSessionSummaries(api).finish(CAMPAIGN, 2, LEASE, {
        summary: 'a',
        summaryGm: 'b',
      }),
    ).rejects.toThrow('session summary call failed');
  });

  test('fail records the reason and says whether the lease was the one held', async () => {
    const held = fakeApi('failed');
    expect(await createServerSessionSummaries(held.api).fail(CAMPAIGN, 2, LEASE, 'timeout')).toBe(
      true,
    );
    expect(held.calls).toStrictEqual([
      {
        fn: 'fail_session_summary',
        args: { p_campaign: CAMPAIGN, p_number: 2, p_lease: LEASE, p_error: 'timeout' },
      },
    ]);
    expect(
      await createServerSessionSummaries(fakeApi(null).api).fail(CAMPAIGN, 2, LEASE, 'timeout'),
    ).toBe(false);
  });

  test('fail fails with the database', async () => {
    const { api } = fakeApi(null, { code: '22023' });
    await expect(
      createServerSessionSummaries(api).fail(CAMPAIGN, 2, LEASE, 'timeout'),
    ).rejects.toThrow('session summary call failed');
  });
});

describe('the lines', () => {
  const row = (seq: number, extra: object = {}) => ({
    seq,
    actor_kind: 'person',
    actor_user_id: 'user-1',
    actor_seat_id: null,
    kind: 'message',
    visibility: 'all',
    body: { style: 'speech', text: 'Hola' },
    created_at: '2027-01-01T00:00:00Z',
    author: 'Aldara',
    author_runs_table: false,
    ...extra,
  });

  test('asks for a reader and reads the events with who said them', async () => {
    const { api, calls } = fakeApi([
      7,
      null,
      row(1),
      row(2, { author: null, author_runs_table: true }),
      row(3, { kind: 'dance', body: {} }),
      row(4, { author: 7 }),
    ]);
    const lines = await createServerSessionLines(api).load(CAMPAIGN, 5, 40, 'group');
    expect(calls).toStrictEqual([
      {
        fn: 'session_summary_lines',
        args: { p_campaign: CAMPAIGN, p_from: 5, p_to: 40, p_reader: 'group' },
      },
    ]);
    expect(
      lines.map(({ event, author, runsTable }) => [event.seq, author, runsTable]),
    ).toStrictEqual([
      [1, 'Aldara', false],
      [2, null, true],
      [4, null, false],
    ]);
    expect(lines[0]?.event.content).toStrictEqual({
      kind: 'message',
      style: 'speech',
      text: 'Hola',
    });
  });

  test('says which reader it asks for', async () => {
    const { api, calls } = fakeApi([]);
    await createServerSessionLines(api).load(CAMPAIGN, 1, 2, 'gm');
    expect(calls[0]?.args).toMatchObject({ p_reader: 'gm' });
  });

  test('an answer that is not a list, or an error, is a failure', async () => {
    await expect(
      createServerSessionLines(fakeApi({}).api).load(CAMPAIGN, 1, 2, 'gm'),
    ).rejects.toThrow('session summary call failed');
    await expect(
      createServerSessionLines(fakeApi([], { code: 'x' }).api).load(CAMPAIGN, 1, 2, 'gm'),
    ).rejects.toThrow('session summary call failed');
  });
});

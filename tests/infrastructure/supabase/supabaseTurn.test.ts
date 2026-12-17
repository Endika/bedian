import { describe, expect, test } from 'vitest';
import { IDLE_TURN, TURN_COLUMNS } from '../../../src/application/table/TurnState';
import {
  createSupabaseTurn,
  type SupabaseTurnApi,
} from '../../../src/infrastructure/supabase/supabaseTurn';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

const row = {
  round: 2,
  phase: 'companions',
  gm_step: null,
  opened_by: 'u1',
  acting_seat_id: 's1',
  attempts: 0,
  retry_at: null,
  last_error: null,
  busy_until: null,
  updated_at: '2027-05-30T10:00:00+00:00',
};

type Reply = { data?: unknown; error?: unknown } | { throws: unknown };

function fakeApi(replies: { invoke?: Reply; rpc?: Reply; table?: Reply } = {}) {
  const calls: unknown[] = [];
  const settle = async (reply: Reply = { data: null }) => {
    if ('throws' in reply) throw reply.throws;
    return { data: reply.data ?? null, error: reply.error ?? null };
  };
  const api = {
    functions: {
      invoke(name: string, options: unknown) {
        calls.push({ name, options });
        return settle(replies.invoke);
      },
    },
    rpc(fn: string, args: unknown) {
      calls.push({ fn, args });
      return settle(replies.rpc);
    },
    from(table: string) {
      return {
        select: (columns: string) => ({
          eq: (column: string, value: string) => ({
            maybeSingle() {
              calls.push({ table, columns, column, value });
              return settle(replies.table);
            },
          }),
        }),
      };
    },
  } as unknown as SupabaseTurnApi;
  return { api, calls };
}

const httpError = (code: string) => ({
  name: 'FunctionsHttpError',
  context: { json: async () => ({ error: code }) },
});

describe('read', () => {
  test('asks for the columns that are granted, for the table, and reads the row', async () => {
    const { api, calls } = fakeApi({ table: { data: row } });
    const answer = await createSupabaseTurn(api).read(CAMPAIGN);
    expect(calls).toStrictEqual([
      { table: 'turn_states', columns: TURN_COLUMNS, column: 'campaign_id', value: CAMPAIGN },
    ]);
    expect(answer).toMatchObject({
      ok: true,
      value: { round: 2, phase: 'companions', actingSeatId: 's1' },
    });
  });

  test('a table that never had a round is with the players', async () => {
    const { api } = fakeApi({ table: { data: null } });
    expect(await createSupabaseTurn(api).read(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: IDLE_TURN,
    });
  });

  test('a row that is not what the table keeps is unknown', async () => {
    const { api } = fakeApi({ table: { data: { ...row, lease_id: 'x' } } });
    expect(await createSupabaseTurn(api).read(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test.each(['PGRST205', '42P01', 'PGRST202'])(
    'a database that does not have the table yet (%s) is not ready',
    async (code) => {
      const { api } = fakeApi({ table: { error: { code } } });
      expect(await createSupabaseTurn(api).read(CAMPAIGN)).toStrictEqual({
        ok: false,
        error: 'not_ready',
      });
    },
  );

  test('any other failure is told by what it is, and a thrown one too', async () => {
    const failing = fakeApi({ table: { error: { code: '500' } } });
    expect(await createSupabaseTurn(failing.api).read(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const thrown = fakeApi({ table: { throws: new TypeError('offline') } });
    expect(await createSupabaseTurn(thrown.api).read(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('advance', () => {
  test('asks the gm function to go the round one step on, and reads only what it needs', async () => {
    const { api, calls } = fakeApi({ invoke: { data: { ran: 'gm', next: 'run', more: 1 } } });
    expect(await createSupabaseTurn(api).advance(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: { ran: 'gm', next: 'run' },
    });
    expect(calls).toStrictEqual([
      { name: 'gm', options: { body: { action: 'advance', campaignId: CAMPAIGN } } },
    ]);
  });

  test.each(['gm', 'proposal', 'companion', 'none'])('knows what ran: %s', async (ran) => {
    const { api } = fakeApi({ invoke: { data: { ran, next: 'idle' } } });
    expect(await createSupabaseTurn(api).advance(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: { ran, next: 'idle' },
    });
  });

  test.each(['wait', 'idle'])('knows what comes next: %s', async (nextStep) => {
    const { api } = fakeApi({ invoke: { data: { ran: 'none', next: nextStep } } });
    expect(await createSupabaseTurn(api).advance(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: { ran: 'none', next: nextStep },
    });
  });

  test.each([
    ['an answer that is not an object', 'ok'],
    ['an answer that is null', null],
    ['a step that is not known', { ran: 'robot', next: 'run' }],
    ['a next that is not known', { ran: 'gm', next: 'later' }],
    ['an answer with no next', { ran: 'gm' }],
  ])('%s is unknown', async (_name, data) => {
    const { api } = fakeApi({ invoke: { data } });
    expect(await createSupabaseTurn(api).advance(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('a person who is not at the table is told there is none', async () => {
    const { api } = fakeApi({ invoke: { error: httpError('not_found') } });
    expect(await createSupabaseTurn(api).advance(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'not_found',
    });
  });

  test('a function that is down is unavailable, and a bridge that is not there says so', async () => {
    const down = fakeApi({ invoke: { error: { name: 'FunctionsRelayError' } } });
    expect(await createSupabaseTurn(down.api).advance(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
    const bridge = fakeApi({ invoke: { error: { name: 'BridgeUnreachableError' } } });
    expect(await createSupabaseTurn(bridge.api).advance(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'bridge_down',
    });
  });
});

describe('endGmAnswer and retry', () => {
  test('end the answer of a round through the function of the database', async () => {
    const { api, calls } = fakeApi({ rpc: { data: true } });
    expect(await createSupabaseTurn(api).endGmAnswer(CAMPAIGN, 4)).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(calls).toStrictEqual([
      { fn: 'end_gm_answer', args: { p_campaign: CAMPAIGN, p_round: 4 } },
    ]);
  });

  test('retry the turn through the function of the database, and say when there was nothing to retry', async () => {
    const { api, calls } = fakeApi({ rpc: { data: false } });
    expect(await createSupabaseTurn(api).retry(CAMPAIGN)).toStrictEqual({ ok: true, value: false });
    expect(calls).toStrictEqual([{ fn: 'retry_turn', args: { p_campaign: CAMPAIGN } }]);
  });

  test('an answer that is not a yes or a no is unknown, and a failure is told', async () => {
    const odd = fakeApi({ rpc: { data: 'sí' } });
    expect(await createSupabaseTurn(odd.api).retry(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(await createSupabaseTurn(odd.api).endGmAnswer(CAMPAIGN, 1)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const refused = fakeApi({ rpc: { error: { code: '42501' } } });
    expect(await createSupabaseTurn(refused.api).retry(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(await createSupabaseTurn(refused.api).endGmAnswer(CAMPAIGN, 1)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const thrown = fakeApi({ rpc: { throws: new TypeError('offline') } });
    expect(await createSupabaseTurn(thrown.api).retry(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

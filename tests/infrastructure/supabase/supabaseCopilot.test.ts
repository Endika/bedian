import { describe, expect, test } from 'vitest';
import {
  createSupabaseCopilot,
  type SupabaseCopilotApi,
} from '../../../src/infrastructure/supabase/supabaseCopilot';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';
const ID = 'd0000000-0000-4000-8000-000000000001';

const proposalRow = {
  id: ID,
  campaign_id: CAMPAIGN,
  board_id: BOARD,
  requested_by: 'u1',
  input: null,
  blocks: [{ kind: 'narration', text: 'Hola' }],
  calls: [],
  names: {},
  status: 'pending',
  created_at: '2027-04-10T10:00:00+00:00',
  decided_at: null,
};
const narrationRow = {
  id: 'n1',
  campaign_id: CAMPAIGN,
  proposal_id: ID,
  blocks: [{ kind: 'narration', text: 'Hola' }],
  names: {},
  edited: false,
  created_at: '2027-04-10T10:00:00+00:00',
};

type Reply = { data?: unknown; error?: unknown } | { throws: unknown };

function fakeApi(
  replies: { invoke?: Reply; rpc?: Reply | ((fn: string) => Reply); table?: Reply } = {},
) {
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
      return settle(typeof replies.rpc === 'function' ? replies.rpc(fn) : replies.rpc);
    },
    from(table: string) {
      return {
        select: (columns: string) => ({
          eq: (column: string, value: string) => ({
            eq: (column2: string, value2: string) => ({
              maybeSingle() {
                calls.push({ table, columns, column, value, column2, value2 });
                return settle(replies.table);
              },
            }),
            order: (by: string, options: unknown) => ({
              limit(count: number) {
                calls.push({ table, columns, column, value, by, options, count });
                return settle(replies.table);
              },
            }),
          }),
        }),
      };
    },
  } as unknown as SupabaseCopilotApi;
  return { api, calls };
}

const httpError = (code: string) => ({
  name: 'FunctionsHttpError',
  context: { json: async () => ({ error: code }) },
});

describe('ask', () => {
  const proposed = { actor: 'ia', proposed: true, proposalId: ID, steps: 1, stop: 'done' };

  test('asks the gm function for a turn, with the input only when there is one', async () => {
    const { api, calls } = fakeApi({ invoke: { data: proposed } });
    const copilot = createSupabaseCopilot(api);
    expect(await copilot.ask({ campaignId: CAMPAIGN, boardId: BOARD })).toStrictEqual({
      ok: true,
      value: { proposalId: ID },
    });
    await copilot.ask({ campaignId: CAMPAIGN, boardId: BOARD, input: 'Ana abre' });
    expect(calls).toStrictEqual([
      { name: 'gm', options: { body: { campaignId: CAMPAIGN, boardId: BOARD } } },
      {
        name: 'gm',
        options: { body: { campaignId: CAMPAIGN, boardId: BOARD, input: 'Ana abre' } },
      },
    ]);
  });

  test('carries the spend cap that was hit', async () => {
    const capped = fakeApi({
      invoke: {
        error: {
          name: 'FunctionsHttpError',
          context: { json: async () => ({ error: 'out_of_budget', scope: 'daily' }) },
        },
      },
    });
    expect(
      await createSupabaseCopilot(capped.api).ask({ campaignId: CAMPAIGN, boardId: BOARD }),
    ).toStrictEqual({ ok: false, error: 'out_of_budget', scope: 'daily' });
  });

  test('reads the code of the failure, and a lost connection', async () => {
    const budget = fakeApi({ invoke: { error: httpError('out_of_budget') } });
    expect(
      await createSupabaseCopilot(budget.api).ask({ campaignId: CAMPAIGN, boardId: BOARD }),
    ).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
    });
    const offline = fakeApi({ invoke: { throws: new TypeError('Failed to fetch') } });
    expect(
      await createSupabaseCopilot(offline.api).ask({ campaignId: CAMPAIGN, boardId: BOARD }),
    ).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });

  test('says unknown for an answer that is not a proposal, such as a turn played in the open', async () => {
    const played = fakeApi({
      invoke: { data: { actor: 'ia', steps: 1, stop: 'done', blocks: [], spoke: [], tools: [] } },
    });
    expect(
      await createSupabaseCopilot(played.api).ask({ campaignId: CAMPAIGN, boardId: BOARD }),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('says unknown for a proposal that says it is not one', async () => {
    const denied = fakeApi({ invoke: { data: { ...proposed, proposed: false } } });
    expect(
      await createSupabaseCopilot(denied.api).ask({ campaignId: CAMPAIGN, boardId: BOARD }),
    ).toStrictEqual({ ok: false, error: 'unknown' });
  });
});

describe('pending', () => {
  test('reads the waiting proposal of the table', async () => {
    const { api, calls } = fakeApi({ table: { data: proposalRow } });
    const reply = await createSupabaseCopilot(api).pending(CAMPAIGN);
    expect(reply.ok && reply.value?.id).toBe(ID);
    expect(calls).toStrictEqual([
      {
        table: 'gm_proposals',
        columns: '*',
        column: 'campaign_id',
        value: CAMPAIGN,
        column2: 'status',
        value2: 'pending',
      },
    ]);
  });

  test('is null when none is waiting or the person may not read it', async () => {
    const { api } = fakeApi({ table: { data: null } });
    expect(await createSupabaseCopilot(api).pending(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('says unknown for a row that is not a proposal, and passes on a failure', async () => {
    const odd = fakeApi({ table: { data: { ...proposalRow, status: 'x' } } });
    expect(await createSupabaseCopilot(odd.api).pending(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const failed = fakeApi({ table: { error: { code: '42501' } } });
    expect(await createSupabaseCopilot(failed.api).pending(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('approve', () => {
  const tools = { tools: [{ id: 'c1', name: 'move_token', ok: true, data: { version: 8 } }] };

  test('sends the approval with the texts only when they are given', async () => {
    const { api, calls } = fakeApi({ invoke: { data: tools } });
    const copilot = createSupabaseCopilot(api);
    expect(await copilot.approve({ campaignId: CAMPAIGN, proposalId: ID })).toStrictEqual({
      ok: true,
      value: tools.tools,
    });
    await copilot.approve({ campaignId: CAMPAIGN, proposalId: ID, texts: ['Hola', null] });
    expect(calls).toStrictEqual([
      {
        name: 'gm',
        options: { body: { action: 'approve_proposal', campaignId: CAMPAIGN, proposalId: ID } },
      },
      {
        name: 'gm',
        options: {
          body: {
            action: 'approve_proposal',
            campaignId: CAMPAIGN,
            proposalId: ID,
            texts: ['Hola', null],
          },
        },
      },
    ]);
  });

  test('reads the code of a refusal and says unknown for an answer that is not a report', async () => {
    const gone = fakeApi({ invoke: { error: httpError('not_found') } });
    expect(
      await createSupabaseCopilot(gone.api).approve({ campaignId: CAMPAIGN, proposalId: ID }),
    ).toStrictEqual({
      ok: false,
      error: 'not_found',
    });
    const odd = fakeApi({ invoke: { data: { tools: 'x' } } });
    expect(
      await createSupabaseCopilot(odd.api).approve({ campaignId: CAMPAIGN, proposalId: ID }),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

const BUDGET = { ok: false, error: 'out_of_budget' };
const budgetError = httpError('out_of_budget');

describe('a failure that has a code keeps it', () => {
  test('on every question, even when the answer that comes with it would be readable', async () => {
    const error = budgetError;
    const approve = createSupabaseCopilot(
      fakeApi({ invoke: { data: { tools: [] }, error } }).api,
    ).approve({ campaignId: CAMPAIGN, proposalId: ID });
    const discard = createSupabaseCopilot(fakeApi({ rpc: { data: true, error } }).api).discard(ID);
    const waiting = createSupabaseCopilot(fakeApi({ rpc: { data: true, error } }).api).waiting(
      CAMPAIGN,
    );
    const narrations = createSupabaseCopilot(
      fakeApi({ table: { data: [], error } }).api,
    ).narrations(CAMPAIGN);
    expect(await Promise.all([approve, discard, waiting, narrations])).toStrictEqual([
      BUDGET,
      BUDGET,
      BUDGET,
      BUDGET,
    ]);
  });

  test('on either export, even when the rows that come with it are readable', async () => {
    for (const failing of ['export_gm_proposals', 'export_table_narrations']) {
      const { api } = fakeApi({
        rpc: (fn) => (fn === failing ? { data: [], error: budgetError } : { data: [] }),
      });
      expect(await createSupabaseCopilot(api).exportMine()).toStrictEqual(BUDGET);
    }
  });
});

describe('discard', () => {
  test('asks the database to throw the proposal away', async () => {
    const { api, calls } = fakeApi({ rpc: { data: true } });
    expect(await createSupabaseCopilot(api).discard(ID)).toStrictEqual({ ok: true, value: null });
    expect(calls).toStrictEqual([{ fn: 'discard_gm_proposal', args: { p_id: ID } }]);
  });

  test('is not_found when nothing was waiting, and passes on a failure', async () => {
    expect(
      await createSupabaseCopilot(fakeApi({ rpc: { data: false } }).api).discard(ID),
    ).toStrictEqual({
      ok: false,
      error: 'not_found',
    });
    expect(
      await createSupabaseCopilot(fakeApi({ rpc: { error: { code: '42501' } } }).api).discard(ID),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('waiting', () => {
  test('asks whether a proposal waits', async () => {
    const { api, calls } = fakeApi({ rpc: { data: true } });
    expect(await createSupabaseCopilot(api).waiting(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(calls).toStrictEqual([{ fn: 'gm_proposal_waiting', args: { p_campaign: CAMPAIGN } }]);
  });

  test('says unknown for an answer that is not a yes or a no, and passes on a failure', async () => {
    expect(
      await createSupabaseCopilot(fakeApi({ rpc: { data: 'x' } }).api).waiting(CAMPAIGN),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(
      await createSupabaseCopilot(fakeApi({ rpc: { error: { code: 'x' } } }).api).waiting(CAMPAIGN),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('narrations', () => {
  test('reads the newest narrations of the table, as many as the limit', async () => {
    const { api, calls } = fakeApi({
      table: { data: [narrationRow, { ...narrationRow, id: 'n2' }] },
    });
    const reply = await createSupabaseCopilot(api).narrations(CAMPAIGN);
    expect(reply.ok && reply.value.map((narration) => narration.id)).toStrictEqual(['n1', 'n2']);
    expect(calls).toStrictEqual([
      {
        table: 'table_narrations',
        columns: '*',
        column: 'campaign_id',
        value: CAMPAIGN,
        by: 'created_at',
        options: { ascending: false },
        count: 30,
      },
    ]);
  });

  test('refuses the whole list when one row is not a narration, or when it is no list', async () => {
    const bad = fakeApi({ table: { data: [narrationRow, { ...narrationRow, edited: 1 }] } });
    expect(await createSupabaseCopilot(bad.api).narrations(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const none = fakeApi({ table: { data: null } });
    expect(await createSupabaseCopilot(none.api).narrations(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const failed = fakeApi({ table: { error: { code: 'x' } } });
    expect(await createSupabaseCopilot(failed.api).narrations(CAMPAIGN)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('exportMine', () => {
  test('asks for both exports and keeps the rows as they are stored', async () => {
    const { api, calls } = fakeApi({ rpc: { data: [{ id: 'x', odd: 1 }] } });
    expect(await createSupabaseCopilot(api).exportMine()).toStrictEqual({
      ok: true,
      value: { proposals: [{ id: 'x', odd: 1 }], narrations: [{ id: 'x', odd: 1 }] },
    });
    expect(calls).toStrictEqual([
      { fn: 'export_gm_proposals', args: undefined },
      { fn: 'export_table_narrations', args: undefined },
    ]);
  });

  test('nothing to export is two empty lists', async () => {
    expect(
      await createSupabaseCopilot(fakeApi({ rpc: { data: [] } }).api).exportMine(),
    ).toStrictEqual({ ok: true, value: { proposals: [], narrations: [] } });
  });

  test('rows that are not objects, or a failure, are not a partial export', async () => {
    for (const rpc of [{ data: 'x' }, { data: [1] }, { data: [null] }, { error: { code: 'x' } }]) {
      expect(await createSupabaseCopilot(fakeApi({ rpc }).api).exportMine()).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test('rows of only one of the two exports are not an export', async () => {
    for (const odd of ['export_gm_proposals', 'export_table_narrations']) {
      const { api } = fakeApi({ rpc: (fn) => ({ data: fn === odd ? 'x' : [] }) });
      expect(await createSupabaseCopilot(api).exportMine()).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test('a failure of the second export is not a partial export either', async () => {
    const { api } = fakeApi({ rpc: { data: [] } });
    let asked = 0;
    const failing = {
      ...api,
      rpc: async () =>
        ++asked === 1 ? { data: [], error: null } : { data: null, error: { code: 'x' } },
    } as unknown as SupabaseCopilotApi;
    expect(await createSupabaseCopilot(failing).exportMine()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

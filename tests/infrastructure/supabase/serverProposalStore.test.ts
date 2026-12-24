import { describe, expect, test } from 'vitest';
import { PROPOSAL_COLUMNS } from '../../../src/application/ai/proposals';
import {
  createServerProposalStore,
  type ServerProposalApi,
} from '../../../src/infrastructure/supabase/serverProposalStore';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';
const GM = 'a0000000-0000-4000-8000-000000000001';
const ID = 'd0000000-0000-4000-8000-000000000001';

const row = {
  id: ID,
  campaign_id: CAMPAIGN,
  board_id: BOARD,
  input: 'Ana abre la puerta',
  blocks: [{ kind: 'narration', text: 'La puerta cruje.' }],
  calls: [{ id: 'c1', name: 'move_token', args: { tokenId: 't1', x: 1, y: 2 } }],
  names: { t1: 'Mara' },
  created_at: '2027-04-10T10:00:00+00:00',
};

type Reply = { data?: unknown; error?: { code?: string } | null };

function fakeApi(reply: Reply = {}) {
  const calls: unknown[] = [];
  const answer = async () => ({ data: reply.data ?? null, error: reply.error ?? null });
  const api = {
    from(table: string) {
      return {
        select: (columns: string) => ({
          eq: (c1: string, v1: string) => ({
            eq: (c2: string, v2: string) => ({
              eq: (c3: string, v3: string) => ({
                maybeSingle() {
                  calls.push({
                    table,
                    columns,
                    eq: [
                      [c1, v1],
                      [c2, v2],
                      [c3, v3],
                    ],
                  });
                  return answer();
                },
              }),
            }),
          }),
        }),
      };
    },
    rpc(fn: string, args: unknown) {
      calls.push({ fn, args });
      return answer();
    },
  } as unknown as ServerProposalApi;
  return { api, calls };
}

describe('create', () => {
  const proposal = {
    campaignId: CAMPAIGN,
    boardId: BOARD,
    requestedBy: GM,
    input: null,
    blocks: [{ kind: 'narration' as const, text: 'Hola' }],
    calls: [],
    names: {},
  };

  test('keeps the proposal through the function of the database and gives back its id', async () => {
    const { api, calls } = fakeApi({ data: ID });
    expect(await createServerProposalStore(api).create(proposal)).toStrictEqual({
      ok: true,
      id: ID,
    });
    expect(calls).toStrictEqual([
      {
        fn: 'create_gm_proposal',
        args: {
          p_campaign: CAMPAIGN,
          p_board: BOARD,
          p_user: GM,
          p_input: null,
          p_blocks: proposal.blocks,
          p_calls: [],
          p_names: {},
        },
      },
    ]);
  });

  test('says it failed on an error or an answer that is not an id', async () => {
    for (const reply of [{ error: { code: '42501' } }, { data: null }, { data: true }]) {
      expect(await createServerProposalStore(fakeApi(reply).api).create(proposal)).toStrictEqual({
        ok: false,
      });
    }
  });
});

describe('loadPending', () => {
  test('reads the waiting proposal of the campaign, without what only the screen needs', async () => {
    const { api, calls } = fakeApi({ data: row });
    expect(await createServerProposalStore(api).loadPending(ID, CAMPAIGN)).toStrictEqual({
      id: ID,
      campaignId: CAMPAIGN,
      boardId: BOARD,
      blocks: row.blocks,
      calls: row.calls,
    });
    expect(calls).toStrictEqual([
      {
        table: 'gm_proposals',
        columns: PROPOSAL_COLUMNS,
        eq: [
          ['id', ID],
          ['campaign_id', CAMPAIGN],
          ['status', 'pending'],
        ],
      },
    ]);
  });

  test('is null for no row and for a row that is not a proposal', async () => {
    expect(
      await createServerProposalStore(fakeApi({ data: null }).api).loadPending(ID, CAMPAIGN),
    ).toBeNull();
    const odd = fakeApi({ data: { ...row, blocks: 'x' } });
    expect(await createServerProposalStore(odd.api).loadPending(ID, CAMPAIGN)).toBeNull();
  });

  test('throws when the lookup fails, so that the request answers unavailable', async () => {
    const failing = fakeApi({ error: { code: 'XX000' } });
    await expect(createServerProposalStore(failing.api).loadPending(ID, CAMPAIGN)).rejects.toThrow(
      'proposal lookup failed',
    );
  });
});

describe('approve', () => {
  const blocks = [{ kind: 'narration' as const, text: 'Hola' }];

  test('asks the database to approve and publish in one step', async () => {
    const { api, calls } = fakeApi({ data: true });
    expect(await createServerProposalStore(api).approve(ID, GM, blocks, true)).toBe(true);
    expect(calls).toStrictEqual([
      {
        fn: 'approve_gm_proposal',
        args: { p_id: ID, p_user: GM, p_blocks: blocks, p_edited: true },
      },
    ]);
  });

  test('is false when the proposal was not waiting, and throws when the call fails', async () => {
    expect(
      await createServerProposalStore(fakeApi({ data: false }).api).approve(ID, GM, blocks, false),
    ).toBe(false);
    expect(
      await createServerProposalStore(fakeApi({ data: null }).api).approve(ID, GM, blocks, false),
    ).toBe(false);
    await expect(
      createServerProposalStore(fakeApi({ error: { code: 'XX000' } }).api).approve(
        ID,
        GM,
        blocks,
        false,
      ),
    ).rejects.toThrow('proposal approval failed');
  });
});

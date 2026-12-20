import { describe, expect, test } from 'vitest';
import {
  createServerTrapAuthors,
  createServerTrapStates,
  type ServerTrapApi,
} from '../../../src/infrastructure/supabase/serverTrapStates';

type Failure = { code?: string };

function api(
  options: {
    states?: unknown[] | null;
    stepped?: unknown[] | null;
    stateError?: Failure | null;
    stepError?: Failure | null;
    rpcError?: Failure | null;
    campaign?: unknown;
    campaignError?: Failure | null;
  } = {},
) {
  const calls: { fn: string; args: unknown }[] = [];
  const reads: string[] = [];
  const reply = <T>(data: T, error: Failure | null = null) => Promise.resolve({ data, error });
  const fake = {
    from(table: string) {
      reads.push(table);
      if (table === 'campaigns') {
        return {
          select: (columns: string) => ({
            eq: (column: string, value: string) => ({
              maybeSingle: () => {
                calls.push({ fn: 'campaign', args: [columns, column, value] });
                return reply(options.campaign ?? null, options.campaignError ?? null);
              },
            }),
          }),
        };
      }
      if (table === 'board_secret_states') {
        return {
          select: (columns: string) => ({
            eq: (column: string, value: string) => {
              calls.push({ fn: 'states', args: [columns, column, value] });
              return reply(
                options.states === undefined ? [] : options.states,
                options.stateError ?? null,
              );
            },
          }),
        };
      }
      return {
        select: (columns: string) => ({
          eq: (column: string, value: string) => ({
            eq: (how: string, kind: string) => {
              calls.push({ fn: 'steps', args: [columns, column, value, how, kind] });
              return reply(
                options.stepped === undefined ? [] : options.stepped,
                options.stepError ?? null,
              );
            },
          }),
        }),
      };
    },
    rpc(fn: string, args: unknown) {
      calls.push({ fn, args });
      return reply(null, options.rpcError ?? null);
    },
  } as unknown as ServerTrapApi;
  return { fake, calls, reads };
}

describe('the state of the traps of a board', () => {
  test('is read with the zones that were stepped on, as the server names them', async () => {
    const { fake, calls, reads } = api({
      states: [
        {
          zone_id: 'losa',
          armed: false,
          times_sprung: 2,
          pending_token_id: 't1',
          pending_key: 'k',
        },
        { zone_id: 'red', armed: true, times_sprung: 0, pending_token_id: null, pending_key: null },
      ],
      stepped: [{ zone_id: 'aviso', token_id: 't2' }],
    });
    expect(await createServerTrapStates(fake).read('b1')).toStrictEqual({
      states: [
        { zoneId: 'losa', armed: false, timesSprung: 2, pendingTokenId: 't1', pendingKey: 'k' },
        { zoneId: 'red', armed: true, timesSprung: 0, pendingTokenId: null, pendingKey: null },
      ],
      stepped: [{ zoneId: 'aviso', tokenId: 't2' }],
    });
    expect(calls).toStrictEqual([
      {
        fn: 'states',
        args: ['zone_id, armed, times_sprung, pending_token_id, pending_key', 'board_id', 'b1'],
      },
      { fn: 'steps', args: ['zone_id, token_id', 'board_id', 'b1', 'how', 'step'] },
    ]);
    expect(reads).toStrictEqual(['board_secret_states', 'board_secret_marks']);
  });

  test.each([
    ['the states cannot be read', { stateError: { code: 'x' } }],
    ['the states are none', { states: null }],
    ['the steps cannot be read', { stepError: { code: 'x' } }],
    ['the steps are none', { stepped: null }],
  ])('is not read when %s', async (_name, options) => {
    await expect(createServerTrapStates(api(options).fake).read('b1')).rejects.toThrow(
      'trap lookup failed',
    );
  });

  test('is settled with the key of the effect that was written', async () => {
    const { fake, calls } = api();
    await createServerTrapStates(fake).settle('b1', 'losa', 'k1');
    expect(calls).toStrictEqual([
      { fn: 'board_trap_settle', args: { p_board_id: 'b1', p_zone_id: 'losa', p_key: 'k1' } },
    ]);
    await expect(
      createServerTrapStates(api({ rpcError: { code: 'x' } }).fake).settle('b1', 'losa', 'k1'),
    ).rejects.toThrow('trap settle failed');
  });

  test('is changed by what the game master asks, with the difficulty and the tokens only for a find', async () => {
    const { fake, calls } = api();
    const states = createServerTrapStates(fake);
    expect(await states.act('b1', 'losa', 'found', { dc: 12, tokenIds: ['t1'] })).toBe(true);
    expect(await states.act('b1', 'losa', 'rearm', { dc: 12, tokenIds: ['t1'] })).toBe(true);
    expect(calls).toStrictEqual([
      {
        fn: 'board_secret_act',
        args: {
          p_board_id: 'b1',
          p_zone_id: 'losa',
          p_action: 'found',
          p_dc: 12,
          p_tokens: ['t1'],
        },
      },
      {
        fn: 'board_secret_act',
        args: {
          p_board_id: 'b1',
          p_zone_id: 'losa',
          p_action: 'rearm',
          p_dc: null,
          p_tokens: null,
        },
      },
    ]);
  });

  test('says the board is not there when the database does, and fails on any other error', async () => {
    const gone = createServerTrapStates(api({ rpcError: { code: 'P0002' } }).fake);
    expect(await gone.act('b1', 'losa', 'rearm', { dc: 0, tokenIds: [] })).toBe(false);
    const broken = createServerTrapStates(api({ rpcError: { code: '42501' } }).fake);
    await expect(broken.act('b1', 'losa', 'rearm', { dc: 0, tokenIds: [] })).rejects.toThrow(
      'zone action failed',
    );
    const unnamed = createServerTrapStates(api({ rpcError: {} }).fake);
    await expect(unnamed.act('b1', 'losa', 'rearm', { dc: 0, tokenIds: [] })).rejects.toThrow(
      'zone action failed',
    );
  });
});

describe('who signs the lines of a trap', () => {
  test('is the owner of a campaign a person plays the game master of, and the AI of any other', async () => {
    const asked = api({ campaign: { owner_id: 'u9', gm_mode: 'humano' } });
    const human = createServerTrapAuthors(asked.fake);
    expect(await human('c1')).toStrictEqual({ kind: 'person', userId: 'u9' });
    expect(asked.reads).toStrictEqual(['campaigns']);
    expect(asked.calls).toStrictEqual([
      { fn: 'campaign', args: ['owner_id, gm_mode', 'id', 'c1'] },
    ]);
    const ai = createServerTrapAuthors(api({ campaign: { owner_id: 'u9', gm_mode: 'ia' } }).fake);
    expect(await ai('c1')).toStrictEqual({ kind: 'ai_gm' });
  });

  test('is unknown for a campaign that is not there or cannot be read', async () => {
    await expect(createServerTrapAuthors(api().fake)('c1')).rejects.toThrow(
      'campaign lookup failed',
    );
    await expect(
      createServerTrapAuthors(api({ campaignError: { code: 'x' }, campaign: {} }).fake)('c1'),
    ).rejects.toThrow('campaign lookup failed');
  });
});

import { describe, expect, test } from 'vitest';
import {
  createServerTurnStore,
  type ServerTurnApi,
} from '../../../src/infrastructure/supabase/serverTurnStore';
import type { StepEvent } from '../../../src/server/turn/turnPorts';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const LEASE = 'e0000000-0000-4000-8000-0000000000aa';
const OWNER = 'a0000000-0000-4000-8000-000000000001';
const SEAT = 'd0000000-0000-4000-8000-000000000001';
const COMBAT = 'f0000000-0000-4000-8000-000000000001';
const TOKEN = 'a0000000-0000-4000-8000-000000000002';

type Reply = { data?: unknown; error?: { code?: string } | null };

function fakeApi(replies: Record<string, Reply> = {}) {
  const calls: unknown[] = [];
  const answer = (key: string) => async () => ({
    data: replies[key]?.data ?? null,
    error: replies[key]?.error ?? null,
  });
  const api = {
    rpc(fn: string, args: unknown) {
      calls.push({ rpc: fn, args });
      return answer(fn)();
    },
    from(table: string) {
      return {
        select: (columns: string) => ({
          eq: (c1: string, v1: string) => {
            const done = (rest: unknown[]) => {
              calls.push({ table, columns, eq: [[c1, v1], ...rest] });
              return answer(table)();
            };
            return {
              maybeSingle: () => done([]),
              eq: (c2: string, v2: unknown) => ({ maybeSingle: () => done([[c2, v2]]) }),
            };
          },
        }),
      };
    },
  } as unknown as ServerTurnApi;
  return { api, calls };
}

const combatKey = { combat_id: COMBAT, round: 2, position: 3, kind: 'foe' };
const gmClaim = {
  step: 'gm',
  round: 3,
  lease_id: LEASE,
  attempt: 2,
  owner_id: OWNER,
  gm_mode: 'copiloto',
  answering_upto: 17,
};
const companionClaim = {
  step: 'companion',
  round: 4,
  lease_id: LEASE,
  attempt: 1,
  owner_id: OWNER,
  gm_mode: 'ia',
  seat_id: SEAT,
};

describe('claim', () => {
  test('asks for the step with the lease and reads the game master step', async () => {
    const { api, calls } = fakeApi({ claim_turn_step: { data: gmClaim } });
    expect(await createServerTurnStore(api).claim(CAMPAIGN, 150)).toStrictEqual({
      step: 'gm',
      round: 3,
      leaseId: LEASE,
      attempt: 2,
      ownerId: OWNER,
      gmMode: 'copiloto',
      answeringUpto: 17,
    });
    expect(calls).toStrictEqual([
      { rpc: 'claim_turn_step', args: { p_campaign: CAMPAIGN, p_lease_seconds: 150 } },
    ]);
  });

  test('reads the step of a companion', async () => {
    const { api } = fakeApi({ claim_turn_step: { data: companionClaim } });
    expect(await createServerTurnStore(api).claim(CAMPAIGN, 300)).toStrictEqual({
      step: 'companion',
      round: 4,
      leaseId: LEASE,
      attempt: 1,
      ownerId: OWNER,
      gmMode: 'ia',
      seatId: SEAT,
    });
  });

  test('reads the combat a step was handed out in', async () => {
    const { api } = fakeApi({ claim_turn_step: { data: { ...gmClaim, combat: combatKey } } });
    expect(await createServerTurnStore(api).claim(CAMPAIGN, 150)).toMatchObject({
      step: 'gm',
      combat: { combatId: COMBAT, round: 2, position: 3, kind: 'foe' },
    });
    const close = { ...gmClaim, combat: { ...combatKey, kind: 'close' } };
    expect(
      await createServerTurnStore(fakeApi({ claim_turn_step: { data: close } }).api).claim(
        CAMPAIGN,
        1,
      ),
    ).toMatchObject({ combat: { kind: 'close' } });
    const mate = { ...companionClaim, combat: { ...combatKey, kind: 'companion' } };
    expect(
      await createServerTurnStore(fakeApi({ claim_turn_step: { data: mate } }).api).claim(
        CAMPAIGN,
        1,
      ),
    ).toMatchObject({ step: 'companion', combat: { kind: 'companion' } });
    const answer = { ...gmClaim, combat: { ...combatKey, kind: 'answer' } };
    expect(
      await createServerTurnStore(fakeApi({ claim_turn_step: { data: answer } }).api).claim(
        CAMPAIGN,
        1,
      ),
    ).toMatchObject({ combat: { kind: 'answer' } });
  });

  test('says there is no combat when the database does not', async () => {
    const { api } = fakeApi({ claim_turn_step: { data: gmClaim } });
    expect(await createServerTurnStore(api).claim(CAMPAIGN, 150)).not.toHaveProperty('combat');
  });

  test('has no step when the database has none', async () => {
    expect(await createServerTurnStore(fakeApi().api).claim(CAMPAIGN, 150)).toBeNull();
  });

  test.each([
    ['an error', { error: { code: '22023' } }],
    ['an answer that is no object', { data: 'x' }],
    ['a round that is no number', { data: { ...gmClaim, round: '3' } }],
    ['an attempt that is no number', { data: { ...gmClaim, attempt: '1' } }],
    ['a lease that is no id', { data: { ...gmClaim, lease_id: 'x' } }],
    ['an owner that is no id', { data: { ...gmClaim, owner_id: 'x' } }],
    ['a table with a human game master', { data: { ...gmClaim, gm_mode: 'humano' } }],
    ['a game master step without its limit', { data: { ...gmClaim, answering_upto: '17' } }],
    ['a companion step without its seat', { data: { ...companionClaim, seat_id: 'x' } }],
    ['a step that is neither', { data: { ...gmClaim, step: 'other' } }],
    ['a combat that is null', { data: { ...gmClaim, combat: null } }],
    ['a combat with no id', { data: { ...gmClaim, combat: { ...combatKey, combat_id: 'x' } } }],
    ['a combat with no round', { data: { ...gmClaim, combat: { ...combatKey, round: '2' } } }],
    [
      'a combat with no position',
      { data: { ...gmClaim, combat: { ...combatKey, position: '3' } } },
    ],
    ['a combat of another kind', { data: { ...gmClaim, combat: { ...combatKey, kind: 'dance' } } }],
    [
      'a companion kind for a step of the game master',
      { data: { ...gmClaim, combat: { ...combatKey, kind: 'companion' } } },
    ],
    [
      'a step of a companion of another kind',
      { data: { ...companionClaim, combat: { ...combatKey, kind: 'foe' } } },
    ],
    ['a step that is neither, with a seat', { data: { ...companionClaim, step: 'other' } }],
  ])('refuses %s', async (_name, reply) => {
    await expect(
      createServerTurnStore(fakeApi({ claim_turn_step: reply }).api).claim(CAMPAIGN, 150),
    ).rejects.toThrow(/turn lookup failed/);
  });
});

describe('finish', () => {
  const position = { round: 3, phase: 'companions', gm_step: null, appended: 2 };
  const gm = { kind: 'ai_gm' } as const;
  const seat = { kind: 'companion', seatId: SEAT } as const;
  const events: StepEvent[] = [
    { actor: gm, kind: 'narration', body: { text: 'Llueve.' } },
    { actor: gm, kind: 'speech', body: { tokenId: TOKEN, name: 'Aldara', text: 'Hola.' } },
    { actor: seat, kind: 'speech', body: { tokenId: TOKEN, name: 'Bran', text: 'Eh.' } },
  ];

  test('sends the events as the database reads them and says where the round stands', async () => {
    const { api, calls } = fakeApi({ finish_turn_step: { data: position } });
    expect(await createServerTurnStore(api).finish(CAMPAIGN, LEASE, events, null)).toStrictEqual({
      phase: 'companions',
      gmStep: null,
      retryAt: 0,
      busy: false,
    });
    expect(calls).toStrictEqual([
      {
        rpc: 'finish_turn_step',
        args: {
          p_campaign: CAMPAIGN,
          p_lease: LEASE,
          p_proposal: null,
          p_events: [
            {
              actor_kind: 'ai_gm',
              kind: 'narration',
              visibility: 'all',
              body: { text: 'Llueve.' },
            },
            {
              actor_kind: 'ai_gm',
              kind: 'speech',
              visibility: 'all',
              body: { token_id: TOKEN, name: 'Aldara', text: 'Hola.' },
            },
            {
              actor_kind: 'companion',
              actor_seat_id: SEAT,
              kind: 'speech',
              visibility: 'all',
              body: { token_id: TOKEN, name: 'Bran', text: 'Eh.' },
            },
          ],
        },
      },
    ]);
  });

  test('sends the proposal and reads the review it leaves', async () => {
    const { api, calls } = fakeApi({
      finish_turn_step: { data: { ...position, phase: 'gm', gm_step: 'review' } },
    });
    const store = createServerTurnStore(api);
    expect(await store.finish(CAMPAIGN, LEASE, [], 'p1')).toMatchObject({
      phase: 'gm',
      gmStep: 'review',
    });
    expect(calls[0]).toMatchObject({ args: { p_events: [], p_proposal: 'p1' } });
  });

  test('says null for a lease that is no longer the one held, and throws on an error or a bad answer', async () => {
    expect(await createServerTurnStore(fakeApi().api).finish(CAMPAIGN, LEASE, [], null)).toBeNull();
    const broken = fakeApi({ finish_turn_step: { error: { code: '22023' } } }).api;
    await expect(createServerTurnStore(broken).finish(CAMPAIGN, LEASE, [], null)).rejects.toThrow(
      /turn lookup failed/,
    );
    const odd = fakeApi({ finish_turn_step: { data: { phase: 'elsewhere' } } }).api;
    await expect(createServerTurnStore(odd).finish(CAMPAIGN, LEASE, [], null)).rejects.toThrow(
      /turn lookup failed/,
    );
    const array = fakeApi({
      finish_turn_step: { data: Object.assign(['x'], { phase: 'gm' }) },
    }).api;
    await expect(createServerTurnStore(array).finish(CAMPAIGN, LEASE, [], null)).rejects.toThrow(
      /turn lookup failed/,
    );
    const numeric = fakeApi({ finish_turn_step: { data: { phase: 5 } } }).api;
    await expect(createServerTurnStore(numeric).finish(CAMPAIGN, LEASE, [], null)).rejects.toThrow(
      /turn lookup failed/,
    );
    const text = fakeApi({ finish_turn_step: { data: 'x' } }).api;
    await expect(createServerTurnStore(text).finish(CAMPAIGN, LEASE, [], null)).rejects.toThrow(
      /turn lookup failed/,
    );
  });
});

describe('fail', () => {
  test('sends the error and whether it may be retried, and reads the time of the retry', async () => {
    const { api, calls } = fakeApi({
      fail_turn_step: {
        data: {
          round: 3,
          phase: 'gm',
          gm_step: 'ai',
          attempts: 1,
          retry_at: '2026-12-17T10:00:10+00:00',
          last_error: 'timeout',
        },
      },
    });
    expect(await createServerTurnStore(api).fail(CAMPAIGN, LEASE, 'timeout', true)).toStrictEqual({
      phase: 'gm',
      gmStep: 'ai',
      retryAt: Date.parse('2026-12-17T10:00:10Z'),
      busy: false,
    });
    expect(calls).toStrictEqual([
      {
        rpc: 'fail_turn_step',
        args: { p_campaign: CAMPAIGN, p_lease: LEASE, p_error: 'timeout', p_retryable: true },
      },
    ]);
  });

  test('sends a failure that is not to be retried as it is', async () => {
    const { api, calls } = fakeApi({ fail_turn_step: { data: { phase: 'players' } } });
    await createServerTurnStore(api).fail(CAMPAIGN, LEASE, 'no_board', false);
    expect(calls[0]).toMatchObject({ args: { p_error: 'no_board', p_retryable: false } });
  });

  test('says null for a lease that is no longer the one held, and the game master step is null when it is not a known one', async () => {
    expect(
      await createServerTurnStore(fakeApi().api).fail(CAMPAIGN, LEASE, 'no_board', false),
    ).toBeNull();
    const odd = fakeApi({
      fail_turn_step: { data: { phase: 'players', gm_step: 'other', retry_at: 5 } },
    }).api;
    expect(await createServerTurnStore(odd).fail(CAMPAIGN, LEASE, 'no_board', false)).toStrictEqual(
      {
        phase: 'players',
        gmStep: null,
        retryAt: 0,
        busy: false,
      },
    );
  });

  test.each(['ai', 'review', 'person'])('knows the game master step %s', async (step) => {
    const api = fakeApi({ fail_turn_step: { data: { phase: 'gm', gm_step: step } } }).api;
    expect((await createServerTurnStore(api).fail(CAMPAIGN, LEASE, 'timeout', true))?.gmStep).toBe(
      step,
    );
  });
});

describe('position', () => {
  test('reads the row of the table and says busy while a step has a deadline', async () => {
    const row = {
      phase: 'companions',
      gm_step: null,
      retry_at: null,
      busy_until: '2026-12-17T10:02:30+00:00',
    };
    const { api, calls } = fakeApi({ turn_states: { data: row } });
    expect(await createServerTurnStore(api).position(CAMPAIGN)).toStrictEqual({
      phase: 'companions',
      gmStep: null,
      retryAt: 0,
      busy: true,
    });
    expect(calls).toStrictEqual([
      {
        table: 'turn_states',
        columns: 'phase, gm_step, retry_at, busy_until',
        eq: [['campaign_id', CAMPAIGN]],
      },
    ]);
    const free = fakeApi({ turn_states: { data: { ...row, busy_until: null } } }).api;
    expect((await createServerTurnStore(free).position(CAMPAIGN))?.busy).toBe(false);
  });

  test('has none for a table that has not had a round, and throws on an error', async () => {
    expect(await createServerTurnStore(fakeApi().api).position(CAMPAIGN)).toBeNull();
    const broken = fakeApi({ turn_states: { error: { code: '42501' } } }).api;
    await expect(createServerTurnStore(broken).position(CAMPAIGN)).rejects.toThrow(
      /turn lookup failed/,
    );
  });
});

describe('activeBoard and companionOf', () => {
  test('reads the board the table plays on, or none', async () => {
    const { api, calls } = fakeApi({ campaigns: { data: { active_board_id: 'b1' } } });
    expect(await createServerTurnStore(api).activeBoard(CAMPAIGN)).toBe('b1');
    expect(calls).toStrictEqual([
      { table: 'campaigns', columns: 'active_board_id', eq: [['id', CAMPAIGN]] },
    ]);
    const none = fakeApi({ campaigns: { data: { active_board_id: null } } }).api;
    expect(await createServerTurnStore(none).activeBoard(CAMPAIGN)).toBeNull();
    expect(await createServerTurnStore(fakeApi().api).activeBoard(CAMPAIGN)).toBeNull();
    const broken = fakeApi({ campaigns: { error: { code: '42501' } } }).api;
    await expect(createServerTurnStore(broken).activeBoard(CAMPAIGN)).rejects.toThrow(
      /turn lookup failed/,
    );
  });

  test('reads the principal character of an AI seat, or none', async () => {
    const { api, calls } = fakeApi({ seat_characters: { data: { character_id: 'ch1' } } });
    expect(await createServerTurnStore(api).companionOf(SEAT)).toBe('ch1');
    expect(calls).toStrictEqual([
      {
        table: 'seat_characters',
        columns: 'character_id',
        eq: [
          ['seat_id', SEAT],
          ['principal', true],
        ],
      },
    ]);
    expect(await createServerTurnStore(fakeApi().api).companionOf(SEAT)).toBeNull();
  });
});

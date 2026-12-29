import { describe, expect, test } from 'vitest';
import {
  createServerCastSeats,
  createServerCombatStore,
  type ServerCombatApi,
} from '../../../src/infrastructure/supabase/serverCombatStore';
import type { CombatEvent } from '../../../src/server/combat/ports';

const MOONBEAM = {
  name: 'Rayo de luna',
  when: 'end',
  save: { abilityId: 'con', dc: 14 },
  damage: { dice: '2d10', damageTypeId: 'radiant' },
  halfOnSuccess: true,
  conditionId: null,
  reach: { aroundFeet: 5 },
  spares: [],
} as const;

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const COMBAT = 'e0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';

type Reply = { data: unknown; error: { code?: string } | null };
const ok = (data: unknown): Reply => ({ data, error: null });
const failing = (code?: string): Reply => ({ data: null, error: code ? { code } : {} });

function setup(reply: Reply | Record<string, Reply> = ok(null)) {
  const calls: unknown[][] = [];
  const answer = (key: string) => ('data' in reply ? reply : (reply as Record<string, Reply>)[key]);
  const note = <T>(call: unknown[], result: T): T => {
    calls.push(call);
    return result;
  };
  const record = (table: string) => {
    const query: Record<string, unknown> = {
      select: (...args: unknown[]) => note(['select', table, ...args], query),
      eq: (...args: unknown[]) => note(['eq', ...args], query),
      in: async (...args: unknown[]) => note(['in', ...args], answer(table)),
      order: async (...args: unknown[]) => note(['order', ...args], answer(table)),
      limit: async (...args: unknown[]) => note(['limit', ...args], answer(table)),
      maybeSingle: async () => answer(table),
    };
    return query;
  };
  const api = {
    from: (table: string) => note(['from', table], record(table)),
    rpc: async (fn: string, args: unknown) => note(['rpc', fn, args], answer(fn)),
  } as unknown as ServerCombatApi;
  return { store: createServerCombatStore(api), seats: createServerCastSeats(api), calls };
}

const rpcArgs = (calls: unknown[][], fn: string) =>
  calls.find(([kind, name]) => kind === 'rpc' && name === fn)?.[2] as Record<string, unknown>;

const LINE: CombatEvent = {
  actor: { kind: 'person', userId: 'u1' },
  kind: 'combat',
  visibility: 'all',
  body: { combat_id: COMBAT, step: 'start', round: 1 },
};
const COMPANION_LINE: CombatEvent = {
  ...LINE,
  actor: { kind: 'companion', seatId: 's1' },
  visibility: 'gm',
};
const GM_LINE: CombatEvent = { ...LINE, actor: { kind: 'ai_gm' } };

const EVENT_ROWS = [
  {
    actor_kind: 'person',
    actor_user_id: 'u1',
    actor_seat_id: null,
    kind: 'combat',
    visibility: 'all',
    audience_user_id: null,
    body: LINE.body,
  },
  {
    actor_kind: 'companion',
    actor_user_id: null,
    actor_seat_id: 's1',
    kind: 'combat',
    visibility: 'gm',
    audience_user_id: null,
    body: LINE.body,
  },
  {
    actor_kind: 'ai_gm',
    actor_user_id: null,
    actor_seat_id: null,
    kind: 'combat',
    visibility: 'all',
    audience_user_id: null,
    body: LINE.body,
  },
];

const ACID = {
  name: 'Flecha ácida',
  casterId: 'a0000000-0000-4000-8000-000000000001',
  when: 'end' as const,
  from: 2,
  damage: { dice: '2d4', damageTypeId: 'acid' },
  save: null,
};

describe('the campaign of a combat', () => {
  test('is its owner, its profile and its active board', async () => {
    const { store, calls } = setup(
      ok({ owner_id: 'u1', profile_id: 'srd-5.2', gm_mode: 'ia', active_board_id: BOARD }),
    );
    expect(await store.campaignOf(CAMPAIGN)).toStrictEqual({
      ownerId: 'u1',
      profileId: 'srd-5.2',
      gmMode: 'ia',
      activeBoardId: BOARD,
    });
    expect(calls).toStrictEqual([
      ['from', 'campaigns'],
      ['select', 'campaigns', 'owner_id, profile_id, gm_mode, active_board_id'],
      ['eq', 'id', CAMPAIGN],
    ]);
  });

  test('is none when there is no such campaign, and fails when it cannot be read', async () => {
    expect(await setup(ok(null)).store.campaignOf(CAMPAIGN)).toBeNull();
    await expect(setup(failing('x')).store.campaignOf(CAMPAIGN)).rejects.toThrow(
      'campaign lookup failed',
    );
  });
});

describe('the combat of a campaign', () => {
  const COMBAT_ROW = {
    id: COMBAT,
    campaign_id: CAMPAIGN,
    board_id: BOARD,
    round: 2,
    turn_position: 3,
    version: 7,
  };
  const MEMBER = {
    token_id: 't1',
    position: 1,
    initiative: 14,
    initiative_bonus: 2,
    surprised: true,
    controller: 'companion',
    seat_id: 's1',
    moved_feet: 5,
    dashes: 1,
    action_used: true,
    bonus_used: true,
    attacks_made: 2,
    disengaged: true,
    dodging: true,
    reaction_used: true,
    surged: true,
    marks: ['sneak-attack'],
    hold_reaction: true,
    fell_round: 2,
    aftermath: [ACID],
  };

  test('is read with nothing to come when what is stored cannot be read', async () => {
    const { store } = setup({
      combats: ok(COMBAT_ROW),
      combatants: ok([{ ...MEMBER, aftermath: [{ name: 'x' }] }]),
    });
    expect((await store.current(CAMPAIGN))?.combatants[0]?.aftermath).toStrictEqual([]);
  });

  test('is read with its order, by position', async () => {
    const { store, calls } = setup({ combats: ok(COMBAT_ROW), combatants: ok([MEMBER]) });
    expect(await store.current(CAMPAIGN)).toStrictEqual({
      id: COMBAT,
      campaignId: CAMPAIGN,
      boardId: BOARD,
      round: 2,
      position: 3,
      version: 7,
      combatants: [
        {
          tokenId: 't1',
          position: 1,
          initiative: 14,
          initiativeBonus: 2,
          surprised: true,
          controller: 'companion',
          seatId: 's1',
          movedFeet: 5,
          dashes: 1,
          actionUsed: true,
          bonusUsed: true,
          attacksMade: 2,
          disengaged: true,
          dodging: true,
          reactionUsed: true,
          surged: true,
          marks: ['sneak-attack'],
          holdReaction: true,
          fellRound: 2,
          aftermath: [ACID],
        },
      ],
    });
    expect(calls).toStrictEqual([
      ['from', 'combats'],
      ['select', 'combats', 'id, campaign_id, board_id, round, turn_position, version'],
      ['eq', 'campaign_id', CAMPAIGN],
      ['from', 'combatants'],
      ['select', 'combatants', Object.keys(MEMBER).join(', ')],
      ['eq', 'combat_id', COMBAT],
      ['order', 'position', { ascending: true }],
    ]);
  });

  test('fails when it or its order cannot be read', async () => {
    await expect(setup({ combats: failing('x') }).store.current(CAMPAIGN)).rejects.toThrow(
      'combat lookup failed',
    );
    await expect(
      setup({ combats: ok(COMBAT_ROW), combatants: failing('x') }).store.current(CAMPAIGN),
    ).rejects.toThrow('combatants lookup failed');
    await expect(
      setup({ combats: ok(COMBAT_ROW), combatants: ok(null) }).store.current(CAMPAIGN),
    ).rejects.toThrow('combatants lookup failed');
  });
});

describe('beginning a combat', () => {
  const input = {
    combatId: COMBAT,
    campaignId: CAMPAIGN,
    boardId: BOARD,
    combatants: [
      {
        tokenId: 't1',
        position: 1,
        initiative: 14,
        initiativeBonus: 2,
        surprised: false,
        controller: 'gm' as const,
        seatId: null,
      },
    ],
    events: [LINE, COMPANION_LINE, GM_LINE],
    startedBy: 'u1',
  };

  test('sends the order, the lines and the id the lines already carry', async () => {
    const { store, calls } = setup(ok(COMBAT));
    expect(await store.begin(input)).toStrictEqual({ ok: true, combatId: COMBAT });
    expect(rpcArgs(calls, 'combat_begin')).toStrictEqual({
      p_campaign: CAMPAIGN,
      p_board: BOARD,
      p_combatants: [
        {
          token_id: 't1',
          position: 1,
          initiative: 14,
          initiative_bonus: 2,
          surprised: false,
          controller: 'gm',
          seat_id: null,
        },
      ],
      p_events: EVENT_ROWS,
      p_started_by: 'u1',
      p_id: COMBAT,
    });
  });

  test.each([
    ['55000', 'combat_running'],
    ['22023', 'not_active_board'],
  ])('says %s is %s', async (code, error) => {
    expect(await setup(failing(code)).store.begin(input)).toStrictEqual({ ok: false, error });
  });

  test('is unavailable when the database answers no id', async () => {
    expect(await setup(ok(null)).store.begin(input)).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('applying what happens in a turn', () => {
  const input = {
    combatId: COMBAT,
    round: 2,
    position: 3,
    requestKey: 'k1',
    boardId: BOARD,
    boardVersion: 9,
    tokens: [
      {
        id: 't1',
        hpCurrent: 1,
        conditions: ['prone'],
        exhaustion: 2,
        deathSuccesses: 0,
        deathFailures: 1,
        stable: false,
      },
      { id: 't2' },
    ],
    sheets: [
      { characterId: 'ch1', current: 1, temporary: 0 },
      { characterId: 'ch2', use: { counterId: 'second-wind', max: 3 } },
      { characterId: 'ch3', use: { counterId: 'lay-on-hands', max: 15, uses: 4 } },
      {
        characterId: 'ch4',
        slot: { key: '3', was: 1 },
        concentration: { spellId: 'web', level: 3 },
      },
      {
        characterId: 'ch5',
        concentration: { spellId: 'moonbeam', level: 2, lasting: MOONBEAM },
      },
    ],
    spent: [
      {
        tokenId: 't1',
        movedFeet: 5,
        dashes: 1,
        attacksMade: 1,
        actionUsed: true,
        bonusUsed: false,
        disengaged: true,
        dodging: false,
        reactionUsed: true,
      },
      {
        tokenId: 't2',
        surged: true as const,
        marks: ['sneak-attack'] as const,
        aftermath: [ACID],
      },
    ],
    events: [LINE],
  };

  test('sends where a token was pushed', async () => {
    const { store, calls } = setup(ok({ applied: true, board_version: 10 }));
    await store.apply({ ...input, tokens: [{ id: 't1', to: { x: 3, y: 0 } }] });
    expect(rpcArgs(calls, 'combat_apply')).toMatchObject({ p_tokens: [{ id: 't1', x: 3, y: 0 }] });
  });

  test('sends only what changes of each token and sheet', async () => {
    const { store, calls } = setup(ok({ applied: true, board_version: 10 }));
    expect(await store.apply(input)).toStrictEqual({ applied: true });
    expect(rpcArgs(calls, 'combat_apply')).toStrictEqual({
      p_combat: COMBAT,
      p_round: 2,
      p_position: 3,
      p_request_key: 'k1',
      p_board: BOARD,
      p_board_version: 9,
      p_tokens: [
        {
          id: 't1',
          hp_current: 1,
          conditions: ['prone'],
          exhaustion: 2,
          death_successes: 0,
          death_failures: 1,
          stable: false,
        },
        { id: 't2' },
      ],
      p_sheets: [
        { character_id: 'ch1', current: 1, temporary: 0 },
        { character_id: 'ch2', use: { feature: 'second-wind', max: 3 } },
        { character_id: 'ch3', use: { feature: 'lay-on-hands', max: 15, uses: 4 } },
        {
          character_id: 'ch4',
          slot: { key: '3', was: 1 },
          concentration: { spell_id: 'web', level: 3 },
        },
        {
          character_id: 'ch5',
          concentration: { spell_id: 'moonbeam', level: 2, lasting: MOONBEAM },
        },
      ],
      p_spent: [
        {
          token_id: 't1',
          moved_feet: 5,
          dashes: 1,
          attacks_made: 1,
          action_used: true,
          bonus_used: false,
          disengaged: true,
          dodging: false,
          reaction_used: true,
        },
        { token_id: 't2', surged: true, marks: ['sneak-attack'], aftermath: [ACID] },
      ],
      p_events: [EVENT_ROWS[0]],
    });
  });

  test.each(['replayed', 'turn_moved', 'stale'] as const)(
    'says it was not applied: %s',
    async (reason) => {
      expect(await setup(ok({ applied: false, reason })).store.apply(input)).toStrictEqual({
        applied: false,
        reason,
      });
    },
  );

  test('is stale when the slots of a caster have changed', async () => {
    expect(await setup(failing('BD003')).store.apply(input)).toStrictEqual({
      applied: false,
      reason: 'stale',
    });
  });

  test('fails on an error, on no answer, and on a reason it does not know', async () => {
    for (const reply of [
      failing('x'),
      ok(null),
      ok({ applied: false, reason: 'weird' }),
      ok({ applied: false }),
    ]) {
      await expect(setup(reply).store.apply(input)).rejects.toThrow('combat apply failed');
    }
  });
});

describe('whether an action was done', () => {
  test('is whether the record has a line with its key', async () => {
    const found = setup(ok([{ seq: 4 }]));
    expect(await found.store.done(CAMPAIGN, 'k1')).toBe(true);
    expect(found.calls).toStrictEqual([
      ['from', 'game_events'],
      ['select', 'game_events', 'seq'],
      ['eq', 'campaign_id', CAMPAIGN],
      ['eq', 'request_key', 'k1'],
      ['limit', 1],
    ]);
    expect(await setup(ok([])).store.done(CAMPAIGN, 'k1')).toBe(false);
  });

  test('fails when the record cannot be read', async () => {
    for (const reply of [failing('x'), ok(null)]) {
      await expect(setup(reply).store.done(CAMPAIGN, 'k1')).rejects.toThrow('record lookup failed');
    }
  });
});

describe('passing the turn', () => {
  const input = {
    combatId: COMBAT,
    round: 1,
    position: 2,
    nextRound: 2,
    nextPosition: 1,
    events: [LINE],
  };

  test('sends the turn it leaves and the one it goes to', async () => {
    const { store, calls } = setup(ok({ applied: true, round: 2, position: 1 }));
    expect(await store.advance(input)).toStrictEqual({ ok: true });
    expect(rpcArgs(calls, 'combat_advance')).toStrictEqual({
      p_combat: COMBAT,
      p_round: 1,
      p_position: 2,
      p_next_round: 2,
      p_next_position: 1,
      p_events: [EVENT_ROWS[0]],
    });
  });

  test('says the turn had moved', async () => {
    expect(
      await setup(ok({ applied: false, reason: 'turn_moved' })).store.advance(input),
    ).toStrictEqual({
      ok: false,
      reason: 'turn_moved',
    });
  });

  test('fails on an error or on no answer', async () => {
    for (const reply of [failing('22023'), ok(null)]) {
      await expect(setup(reply).store.advance(input)).rejects.toThrow('combat advance failed');
    }
  });
});

describe('effects outside a combat', () => {
  const input = {
    campaignId: CAMPAIGN,
    boardId: BOARD,
    boardVersion: 4,
    requestKey: 'k1',
    tokens: [{ id: 't1', hpCurrent: 3 }],
    sheets: [{ characterId: 'c1', current: 3 }],
    events: [LINE],
  };

  test('sends what changes, the version it saw and the key', async () => {
    const { store, calls } = setup(ok({ applied: true, board_version: 5 }));
    expect(await store.applyOutside(input)).toStrictEqual({ applied: true });
    expect(rpcArgs(calls, 'board_apply_effects')).toStrictEqual({
      p_campaign: CAMPAIGN,
      p_board: BOARD,
      p_board_version: 4,
      p_request_key: 'k1',
      p_tokens: [{ id: 't1', hp_current: 3 }],
      p_sheets: [{ character_id: 'c1', current: 3 }],
      p_events: [EVENT_ROWS[0]],
    });
  });

  test('says why nothing was applied', async () => {
    for (const reason of ['replayed', 'stale', 'combat_running'] as const) {
      expect(await setup(ok({ applied: false, reason })).store.applyOutside(input)).toStrictEqual({
        applied: false,
        reason,
      });
    }
  });

  test('is stale when the slots of a caster have changed', async () => {
    expect(await setup(failing('BD003')).store.applyOutside(input)).toStrictEqual({
      applied: false,
      reason: 'stale',
    });
  });

  test('fails on an error, on no answer and on a reason it does not know', async () => {
    for (const reply of [failing('22023'), ok(null), ok({ applied: false, reason: 'other' })]) {
      await expect(setup(reply).store.applyOutside(input)).rejects.toThrow('effects apply failed');
    }
  });
});

describe('joining a combat', () => {
  const input = {
    combatId: COMBAT,
    round: 2,
    position: 3,
    combatants: [
      {
        tokenId: 't1',
        position: 1,
        initiative: 12,
        initiativeBonus: 2,
        surprised: true,
        controller: 'gm' as const,
        seatId: null,
      },
    ],
    events: [LINE],
  };

  test('sends the turn it saw and the whole order', async () => {
    const { store, calls } = setup(ok({ applied: true }));
    expect(await store.join(input)).toStrictEqual({ ok: true });
    expect(rpcArgs(calls, 'combat_join')).toStrictEqual({
      p_combat: COMBAT,
      p_round: 2,
      p_position: 3,
      p_combatants: [
        {
          token_id: 't1',
          position: 1,
          initiative: 12,
          initiative_bonus: 2,
          surprised: true,
          controller: 'gm',
          seat_id: null,
        },
      ],
      p_events: [EVENT_ROWS[0]],
    });
  });

  test('says the turn had moved', async () => {
    expect(
      await setup(ok({ applied: false, reason: 'turn_moved' })).store.join(input),
    ).toStrictEqual({ ok: false, reason: 'turn_moved' });
  });

  test('fails on an error or on no answer', async () => {
    for (const reply of [failing('22023'), ok(null)]) {
      await expect(setup(reply).store.join(input)).rejects.toThrow('combat join failed');
    }
  });
});

describe('the switch of a reaction', () => {
  test('sends the creature and whether it keeps its reaction, and says whether it was in the order', async () => {
    const { store, calls } = setup(ok(true));
    expect(await store.holdReaction(COMBAT, 't1', true)).toBe(true);
    expect(rpcArgs(calls, 'combat_hold_reaction')).toStrictEqual({
      p_combat: COMBAT,
      p_token_id: 't1',
      p_hold: true,
    });
    expect(await setup(ok(false)).store.holdReaction(COMBAT, 't1', false)).toBe(false);
  });

  test('fails on an error or on an answer that is not yes or no', async () => {
    await expect(setup(failing('XX000')).store.holdReaction(COMBAT, 't1', true)).rejects.toThrow();
    await expect(setup(ok(null)).store.holdReaction(COMBAT, 't1', true)).rejects.toThrow();
  });
});

describe('ending a combat', () => {
  test('says whether there was one', async () => {
    const yes = setup(ok(true));
    expect(await yes.store.finish(COMBAT, [LINE], ['prone'])).toBe(true);
    expect(rpcArgs(yes.calls, 'combat_finish')).toStrictEqual({
      p_combat: COMBAT,
      p_events: [EVENT_ROWS[0]],
      p_ended: ['prone'],
    });
    expect(await setup(ok(false)).store.finish(COMBAT, [], [])).toBe(false);
  });

  test('fails on an error or on an answer that is not yes or no', async () => {
    for (const reply of [failing('x'), ok(null), ok('yes')]) {
      await expect(setup(reply).store.finish(COMBAT, [], [])).rejects.toThrow(
        'combat finish failed',
      );
    }
  });
});

describe('the seats of the characters', () => {
  const ROWS = [
    {
      character_id: 'ch1',
      seat_id: 's1',
      campaign_seats: { campaign_id: CAMPAIGN, controller: 'ai' },
    },
    {
      character_id: 'ch2',
      seat_id: 's2',
      campaign_seats: { campaign_id: CAMPAIGN, controller: 'player' },
    },
  ];

  test('are the seat each is cast in, and whether the AI plays it', async () => {
    const { seats, calls } = setup(ok(ROWS));
    expect(await seats.of(CAMPAIGN, ['ch1', 'ch2'])).toStrictEqual(
      new Map([
        ['ch1', { seatId: 's1', ai: true }],
        ['ch2', { seatId: 's2', ai: false }],
      ]),
    );
    expect(calls).toStrictEqual([
      ['from', 'seat_characters'],
      [
        'select',
        'seat_characters',
        'character_id, seat_id, campaign_seats!inner(campaign_id, controller)',
      ],
      ['eq', 'campaign_seats.campaign_id', CAMPAIGN],
      ['in', 'character_id', ['ch1', 'ch2']],
    ]);
  });

  test('are none for no characters, and nothing is asked', async () => {
    const { seats, calls } = setup(ok(ROWS));
    expect(await seats.of(CAMPAIGN, [])).toStrictEqual(new Map());
    expect(calls).toStrictEqual([]);
  });

  test('fail when they cannot be read', async () => {
    for (const reply of [failing('x'), ok(null)]) {
      await expect(setup(reply).seats.of(CAMPAIGN, ['ch1'])).rejects.toThrow('cast lookup failed');
    }
  });
});

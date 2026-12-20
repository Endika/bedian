import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import type { Character } from '../../../src/domain/character/Character';
import type { RestFacts } from '../../../src/domain/mechanics/srd/restFacts';
import {
  createServerRestStore,
  type ServerRestApi,
} from '../../../src/infrastructure/supabase/serverRestStore';
import { type StoredTokenRow, TOKEN_COLUMNS } from '../../../src/infrastructure/supabase/tokenRow';
import type { RestWrite, ShortRestWrite, SpendWrite } from '../../../src/server/rest/ports';
import { full } from '../../application/ai/contextFixtures';
import { makeCharacter } from '../../domain/character/characterFixtures';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD_A = 'b0000000-0000-4000-8000-00000000000a';
const BOARD_B = 'b0000000-0000-4000-8000-00000000000b';
const ALDARA = 'a1000000-0000-4000-8000-000000000001';
const MULA = 'a1000000-0000-4000-8000-000000000002';
const KEY = 'e0000000-0000-4000-8000-000000000001';

type Reply = { data: unknown; error: { code?: string } | null };
const ok = (data: unknown): Reply => ({ data, error: null });
const failing: Reply = { data: null, error: { code: 'x' } };
const failingWith = (data: unknown): Reply => ({ data, error: { code: 'x' } });

const FACTS: RestFacts = {
  maxHitPoints: 30,
  constitutionModifier: 2,
  saveBonuses: { con: 4, wis: 1 },
  classDice: [{ level: 3, die: 10 }],
};

const sheetRow = (
  id: string,
  current: number,
  temporary = 0,
  stamp = '2026-12-19T20:00:00.123456+00:00',
  equipment: Character['equipment'] = [],
) => {
  const { schemaVersion, data } = toColumns(
    makeCharacter({ id, hitPoints: { current, temporary }, equipment }),
  );
  return { id, profile_id: 'srd-5.2', schema_version: schemaVersion, data, updated_at: stamp };
};

const tokenRow = (
  id: string,
  boardId: string,
  characterId: string | null,
): StoredTokenRow & { board_id: string } => ({
  id,
  board_id: boardId,
  side: 'party',
  owner_id: null,
  character_id: characterId,
  x: 1,
  y: 1,
  size: 1,
  category: 'medium',
  label: 'Aldara',
  ambient_script: null,
  speed_feet: 30,
  darkvision_feet: 0,
  light: null,
  visible_to_party: true,
  hidden: false,
  exhaustion: 2,
});

function setup(
  answers: Record<string, Reply> = {},
  { loads = true, knowsMax = true }: { loads?: boolean; knowsMax?: boolean } = {},
) {
  const calls: unknown[][] = [];
  const answerOf = (key: string): Reply => answers[key] ?? ok(null);
  const record = (table: string) => {
    const query: Record<string, unknown> = {
      select: (...args: unknown[]) => {
        calls.push(['select', table, ...args]);
        return query;
      },
      eq: (...args: unknown[]) => {
        calls.push(['eq', table, ...args]);
        return query;
      },
      in: (...args: unknown[]) => {
        calls.push(['in', table, ...args]);
        return query;
      },
      limit: (...args: unknown[]) => {
        calls.push(['limit', table, ...args]);
        return query;
      },
      maybeSingle: async () => answerOf(table),
      // biome-ignore lint/suspicious/noThenProperty: the fake stands for an awaitable query builder.
      then: (resolve: (reply: Reply) => unknown) => resolve(answerOf(table)),
    };
    return query;
  };
  const api = {
    from: (table: string) => record(table),
    rpc: async (fn: string, args: unknown) => {
      calls.push(['rpc', fn, args]);
      return answerOf(fn);
    },
  } as unknown as ServerRestApi;
  const store = createServerRestStore(
    api,
    { load: async () => (loads ? full : null) },
    (profileId) => (knowsMax && profileId === 'srd-5.2' ? (): RestFacts => FACTS : null),
  );
  return { store, calls };
}

const WRITE: RestWrite = {
  campaignId: CAMPAIGN,
  requestKey: KEY,
  day: 4,
  boards: [
    { id: BOARD_A, version: 7, tokens: [{ id: 't1', exhaustion: 1 }, { id: 't2' }] },
    { id: BOARD_B, version: 3, tokens: [] },
  ],
  sheets: [
    { characterId: ALDARA, updatedAt: 'stamp', current: 30, temporary: 0 },
    { characterId: MULA, updatedAt: 'stamp-2' },
    { characterId: 'only-current', updatedAt: 's', current: 4 },
    { characterId: 'only-temporary', updatedAt: 's', temporary: 0 },
  ],
  wear: [{ characterId: ALDARA, spentHitDice: {} }],
  event: {
    actor: { kind: 'person', userId: 'u1' },
    visibility: 'all',
    body: { what: 'long', day: 4, who: [{ name: 'Aldara', hp: 25 }] },
  },
};

const SHORT: ShortRestWrite = {
  campaignId: CAMPAIGN,
  requestKey: KEY,
  day: 4,
  window: [ALDARA, MULA],
  event: {
    actor: { kind: 'person', userId: 'u1' },
    visibility: 'all',
    body: { what: 'short', day: 4, who: [{ name: 'Aldara' }], interrupted: true },
  },
};

const SPEND: SpendWrite = {
  campaignId: CAMPAIGN,
  requestKey: KEY,
  characterId: ALDARA,
  sides: 8,
  limit: 3,
  heal: 6,
  maxHitPoints: 30,
  event: {
    actor: { kind: 'person', userId: 'u1' },
    visibility: 'gm',
    body: { what: 'spent', day: 4, who: [{ name: 'Aldara', die: 8 }] },
  },
};

const rpcArgs = (calls: unknown[][]) => calls.find(([kind]) => kind === 'rpc')?.[2];

describe('the campaign of a rest', () => {
  test('is its owner and its profile, or none', async () => {
    const found = setup({ campaigns: ok({ owner_id: 'u0', profile_id: 'srd-5.2' }) });
    expect(await found.store.campaignOf(CAMPAIGN)).toStrictEqual({
      ownerId: 'u0',
      profileId: 'srd-5.2',
    });
    expect(found.calls).toStrictEqual([
      ['select', 'campaigns', 'owner_id, profile_id'],
      ['eq', 'campaigns', 'id', CAMPAIGN],
    ]);
    expect(await setup({ campaigns: ok(null) }).store.campaignOf(CAMPAIGN)).toBeNull();
    await expect(setup({ campaigns: failing }).store.campaignOf(CAMPAIGN)).rejects.toThrow(
      'campaign lookup failed',
    );
  });
});

describe('the day of a table', () => {
  test('is the one its row says, or the first', async () => {
    const found = setup({ campaign_days: ok({ day: 9 }) });
    expect(await found.store.day(CAMPAIGN)).toBe(9);
    expect(found.calls).toStrictEqual([
      ['select', 'campaign_days', 'day'],
      ['eq', 'campaign_days', 'campaign_id', CAMPAIGN],
    ]);
    expect(await setup({ campaign_days: ok(null) }).store.day(CAMPAIGN)).toBe(1);
    await expect(setup({ campaign_days: failing }).store.day(CAMPAIGN)).rejects.toThrow(
      'day lookup failed',
    );
  });
});

describe('who may spend hit dice', () => {
  test('are the characters of the window of the table, or nobody', async () => {
    const found = setup({ campaign_days: ok({ short_rest: [ALDARA] }) });
    expect(await found.store.window(CAMPAIGN)).toStrictEqual([ALDARA]);
    expect(found.calls).toStrictEqual([
      ['select', 'campaign_days', 'short_rest'],
      ['eq', 'campaign_days', 'campaign_id', CAMPAIGN],
    ]);
    expect(await setup({ campaign_days: ok(null) }).store.window(CAMPAIGN)).toStrictEqual([]);
    await expect(setup({ campaign_days: failing }).store.window(CAMPAIGN)).rejects.toThrow(
      'window lookup failed',
    );
  });
});

describe('the characters that an AI plays', () => {
  test('are those cast in the AI seats of the campaign, and nobody when there are none', async () => {
    const found = setup({
      seat_characters: ok([
        { seat_id: 's1', character_id: ALDARA },
        { seat_id: 's2', character_id: MULA },
      ]),
    });
    expect(await found.store.companions(CAMPAIGN)).toStrictEqual([
      { characterId: ALDARA, seatId: 's1' },
      { characterId: MULA, seatId: 's2' },
    ]);
    expect(found.calls).toStrictEqual([
      [
        'select',
        'seat_characters',
        'seat_id, character_id, campaign_seats!inner(campaign_id, controller)',
      ],
      ['eq', 'seat_characters', 'campaign_seats.campaign_id', CAMPAIGN],
      ['eq', 'seat_characters', 'campaign_seats.controller', 'ai'],
    ]);
    expect(await setup({ seat_characters: ok([]) }).store.companions(CAMPAIGN)).toStrictEqual([]);
  });

  test('cannot be read from a failed or an empty answer', async () => {
    await expect(setup({ seat_characters: failing }).store.companions(CAMPAIGN)).rejects.toThrow(
      'companions lookup failed',
    );
    await expect(setup({ seat_characters: ok(null) }).store.companions(CAMPAIGN)).rejects.toThrow(
      'companions lookup failed',
    );
  });
});

describe('a combat on the table', () => {
  test('is known by its row', async () => {
    expect(await setup({ combats: ok({ id: 'x' }) }).store.combatRunning(CAMPAIGN)).toBe(true);
    expect(await setup({ combats: ok(null) }).store.combatRunning(CAMPAIGN)).toBe(false);
    const asked = setup({ combats: ok(null) });
    await asked.store.combatRunning(CAMPAIGN);
    expect(asked.calls).toStrictEqual([
      ['select', 'combats', 'id'],
      ['eq', 'combats', 'campaign_id', CAMPAIGN],
    ]);
    await expect(setup({ combats: failing }).store.combatRunning(CAMPAIGN)).rejects.toThrow(
      'combat lookup failed',
    );
  });
});

describe('the boards of a table', () => {
  test('are their versions and their tokens, each on its board', async () => {
    const { store, calls } = setup({
      boards: ok([
        { id: BOARD_A, version: 7 },
        { id: BOARD_B, version: 3 },
      ]),
      tokens: ok([
        tokenRow('t1', BOARD_A, ALDARA),
        tokenRow('t2', BOARD_B, MULA),
        tokenRow('t3', BOARD_A, null),
      ]),
    });
    const boards = await store.boards(CAMPAIGN);
    expect(
      boards.map(({ id, version, tokens }) => [id, version, tokens.map(({ id: t }) => t)]),
    ).toStrictEqual([
      [BOARD_A, 7, ['t1', 't3']],
      [BOARD_B, 3, ['t2']],
    ]);
    expect(boards[0]?.tokens[0]?.exhaustion).toBe(2);
    expect(calls[0]).toStrictEqual(['select', 'boards', 'id, version']);
    expect(calls[1]).toStrictEqual(['eq', 'boards', 'campaign_id', CAMPAIGN]);
    expect(calls[2]).toStrictEqual(['select', 'tokens', TOKEN_COLUMNS]);
    expect(calls[3]).toStrictEqual(['in', 'tokens', 'board_id', [BOARD_A, BOARD_B]]);
  });

  test('are none, and no tokens are asked for, when it has none', async () => {
    const { store, calls } = setup({ boards: ok([]) });
    expect(await store.boards(CAMPAIGN)).toStrictEqual([]);
    expect(calls.some(([, table]) => table === 'tokens')).toBe(false);
  });

  test('fail when a read does', async () => {
    const one = ok([{ id: BOARD_A, version: 1 }]);
    const boards = (answers: Record<string, Reply>) => setup(answers).store.boards(CAMPAIGN);
    await expect(boards({ boards: failing })).rejects.toThrow('boards lookup failed');
    await expect(boards({ boards: failingWith([]) })).rejects.toThrow('boards lookup failed');
    await expect(boards({ boards: ok(null) })).rejects.toThrow('boards lookup failed');
    await expect(boards({ boards: one, tokens: failing })).rejects.toThrow('tokens lookup failed');
    await expect(boards({ boards: one, tokens: failingWith([]) })).rejects.toThrow(
      'tokens lookup failed',
    );
    await expect(boards({ boards: one, tokens: ok(null) })).rejects.toThrow('tokens lookup failed');
  });
});

describe('the sheets of a table', () => {
  test('are the hit points they hold, the most the rules give and the stamp they were read at', async () => {
    const { store, calls } = setup({
      characters: ok([sheetRow(ALDARA, 12, 3), sheetRow(MULA, 0, 0, 'other')]),
    });
    expect(await store.sheets('srd-5.2', [ALDARA, MULA])).toStrictEqual(
      new Map([
        [
          ALDARA,
          {
            updatedAt: '2026-12-19T20:00:00.123456+00:00',
            hitPoints: 12,
            maxHitPoints: 30,
            temporaryHitPoints: 3,
            constitutionModifier: 2,
            classDice: [{ level: 3, die: 10 }],
            saveBonuses: { con: 4, wis: 1 },
            items: {},
          },
        ],
        [
          MULA,
          {
            updatedAt: 'other',
            hitPoints: 0,
            maxHitPoints: 30,
            temporaryHitPoints: 0,
            constitutionModifier: 2,
            classDice: [{ level: 3, die: 10 }],
            saveBonuses: { con: 4, wis: 1 },
            items: {},
          },
        ],
      ]),
    );
    expect(calls).toStrictEqual([
      ['select', 'characters', 'id, profile_id, schema_version, data, updated_at'],
      ['in', 'characters', 'id', [ALDARA, MULA]],
      ['eq', 'characters', 'profile_id', 'srd-5.2'],
    ]);
  });

  test('say how many of each thing they carry, whatever the stack it is in', async () => {
    const { store } = setup({
      characters: ok([
        sheetRow(ALDARA, 1, 0, 'stamp', [
          { itemId: 'rations', quantity: 2, equipped: false },
          { itemId: 'rope', quantity: 1, equipped: false },
          { itemId: 'rations', quantity: 3, equipped: true },
        ]),
      ]),
    });
    expect((await store.sheets('srd-5.2', [ALDARA])).get(ALDARA)?.items).toStrictEqual({
      rations: 5,
      rope: 1,
    });
  });

  test('leave out a sheet that cannot be read', async () => {
    const broken = { ...sheetRow(MULA, 0), data: { nope: true } };
    const { store } = setup({ characters: ok([sheetRow(ALDARA, 1), broken]) });
    expect([...(await store.sheets('srd-5.2', [ALDARA, MULA])).keys()]).toStrictEqual([ALDARA]);
  });

  test.each([
    ['for a profile it cannot load', { loads: false }, [ALDARA]],
    ['for a profile whose hit points it cannot work out', { knowsMax: false }, [ALDARA]],
    ['for nobody', {}, []],
  ])('are none %s, and nothing is asked for', async (_, options, ids) => {
    const { store, calls } = setup({ characters: ok([sheetRow(ALDARA, 1)]) }, options);
    expect((await store.sheets('srd-5.2', ids)).size).toBe(0);
    expect(calls).toStrictEqual([]);
  });

  test('fail when a read does', async () => {
    const sheets = (reply: Reply) => setup({ characters: reply }).store.sheets('srd-5.2', [ALDARA]);
    await expect(sheets(failing)).rejects.toThrow('sheet lookup failed');
    await expect(sheets(failingWith([sheetRow(ALDARA, 1)]))).rejects.toThrow('sheet lookup failed');
    await expect(sheets(ok(null))).rejects.toThrow('sheet lookup failed');
  });
});

describe('what the characters have spent', () => {
  test('is the dice of those that have spent some', async () => {
    const { store, calls } = setup({
      character_wear: ok([{ character_id: ALDARA, spent_hit_dice: { '8': 2 } }]),
    });
    expect(await store.spent([ALDARA, MULA])).toStrictEqual(new Map([[ALDARA, { '8': 2 }]]));
    expect(calls).toStrictEqual([
      ['select', 'character_wear', 'character_id, spent_hit_dice'],
      ['in', 'character_wear', 'character_id', [ALDARA, MULA]],
    ]);
  });

  test('is nothing, and nothing is asked for, with nobody', async () => {
    const { store, calls } = setup();
    expect((await store.spent([])).size).toBe(0);
    expect(calls).toStrictEqual([]);
  });

  test('fails when the read does', async () => {
    const spent = (reply: Reply) => setup({ character_wear: reply }).store.spent([ALDARA]);
    await expect(spent(failing)).rejects.toThrow('wear lookup failed');
    await expect(spent(failingWith([]))).rejects.toThrow('wear lookup failed');
    await expect(spent(ok(null))).rejects.toThrow('wear lookup failed');
  });
});

describe('whether a table counts food and water', () => {
  test('is what its row says, or no', async () => {
    const found = setup({ campaign_days: ok({ needs: 'count' }) });
    expect(await found.store.needsMode(CAMPAIGN)).toBe('count');
    expect(found.calls).toStrictEqual([
      ['select', 'campaign_days', 'needs'],
      ['eq', 'campaign_days', 'campaign_id', CAMPAIGN],
    ]);
    expect(await setup({ campaign_days: ok(null) }).store.needsMode(CAMPAIGN)).toBe('off');
    await expect(setup({ campaign_days: failing }).store.needsMode(CAMPAIGN)).rejects.toThrow();
  });

  test('is changed by one call, which says what it did', async () => {
    const { store, calls } = setup({ rest_needs: ok({ mode: 'count' }) });
    await store.setNeeds(CAMPAIGN, 'count');
    expect(calls).toStrictEqual([['rpc', 'rest_needs', { p_campaign: CAMPAIGN, p_mode: 'count' }]]);
  });

  test.each([
    ['fails', failing],
    ['says nothing', ok(null)],
    ['says another mode', ok({ mode: 'off' })],
  ])('is not changed when the database %s', async (_, answer) => {
    await expect(setup({ rest_needs: answer }).store.setNeeds(CAMPAIGN, 'count')).rejects.toThrow(
      'needs change failed',
    );
  });
});

describe('whether a table asks a save for its nights without sleep', () => {
  test('is what its row says, or no', async () => {
    const found = setup({ campaign_days: ok({ sleep_saves: true }) });
    expect(await found.store.sleepSaves(CAMPAIGN)).toBe(true);
    expect(found.calls).toStrictEqual([
      ['select', 'campaign_days', 'sleep_saves'],
      ['eq', 'campaign_days', 'campaign_id', CAMPAIGN],
    ]);
    expect(
      await setup({ campaign_days: ok({ sleep_saves: false }) }).store.sleepSaves(CAMPAIGN),
    ).toBe(false);
    expect(await setup({ campaign_days: ok(null) }).store.sleepSaves(CAMPAIGN)).toBe(false);
    await expect(setup({ campaign_days: failing }).store.sleepSaves(CAMPAIGN)).rejects.toThrow(
      'sleep lookup failed',
    );
  });

  test.each([true, false])('is changed by one call, which says what it did: %s', async (on) => {
    const { store, calls } = setup({ rest_sleep: ok({ on }) });
    await store.setSleepSaves(CAMPAIGN, on);
    expect(calls).toStrictEqual([['rpc', 'rest_sleep', { p_campaign: CAMPAIGN, p_on: on }]]);
  });

  test.each([
    ['fails', failing],
    ['says nothing', ok(null)],
    ['says the other', ok({ on: false })],
  ])('is not changed when the database %s', async (_, answer) => {
    await expect(setup({ rest_sleep: answer }).store.setSleepSaves(CAMPAIGN, true)).rejects.toThrow(
      'sleep change failed',
    );
  });
});

describe('the nights without a long rest of the characters', () => {
  test('are what they count, for those that have a row', async () => {
    const { store, calls } = setup({
      character_wear: ok([{ character_id: ALDARA, sleepless_nights: 3 }]),
    });
    expect(await store.sleepless([ALDARA, MULA])).toStrictEqual(new Map([[ALDARA, 3]]));
    expect(calls).toStrictEqual([
      ['select', 'character_wear', 'character_id, sleepless_nights'],
      ['in', 'character_wear', 'character_id', [ALDARA, MULA]],
    ]);
  });

  test('are nothing, and nothing is asked for, with nobody', async () => {
    const { store, calls } = setup();
    expect((await store.sleepless([])).size).toBe(0);
    expect(calls).toStrictEqual([]);
  });

  test('fail when the read does', async () => {
    await expect(setup({ character_wear: failing }).store.sleepless([ALDARA])).rejects.toThrow(
      'wear lookup failed',
    );
    await expect(setup({ character_wear: ok(null) }).store.sleepless([ALDARA])).rejects.toThrow(
      'wear lookup failed',
    );
  });
});

describe('what hunger and thirst have done to the characters', () => {
  test('is what they count, for those that have something', async () => {
    const { store, calls } = setup({
      character_wear: ok([
        {
          character_id: ALDARA,
          days_without_food: 2,
          hunger_levels: 1,
          thirst_levels: 3,
          empty_waterskins: 4,
        },
      ]),
    });
    expect(await store.wear([ALDARA, MULA])).toStrictEqual(
      new Map([
        [ALDARA, { daysWithoutFood: 2, hungerLevels: 1, thirstLevels: 3, emptyWaterskins: 4 }],
      ]),
    );
    expect(calls).toStrictEqual([
      [
        'select',
        'character_wear',
        'character_id, days_without_food, hunger_levels, thirst_levels, empty_waterskins',
      ],
      ['in', 'character_wear', 'character_id', [ALDARA, MULA]],
    ]);
  });

  test('is nothing, and nothing is asked for, with nobody', async () => {
    const { store, calls } = setup();
    expect((await store.wear([])).size).toBe(0);
    expect(calls).toStrictEqual([]);
  });

  test('fails when the read does', async () => {
    await expect(setup({ character_wear: failing }).store.wear([ALDARA])).rejects.toThrow(
      'wear lookup failed',
    );
    await expect(setup({ character_wear: ok(null) }).store.wear([ALDARA])).rejects.toThrow(
      'wear lookup failed',
    );
  });
});

describe('the record of a table', () => {
  test('says whether a line with the key is there', async () => {
    const found = setup({ game_events: ok([{ seq: 4 }]) });
    expect(await found.store.done(CAMPAIGN, KEY)).toBe(true);
    expect(found.calls).toStrictEqual([
      ['select', 'game_events', 'seq'],
      ['eq', 'game_events', 'campaign_id', CAMPAIGN],
      ['eq', 'game_events', 'request_key', KEY],
      ['limit', 'game_events', 1],
    ]);
    expect(await setup({ game_events: ok([]) }).store.done(CAMPAIGN, KEY)).toBe(false);
    const done = (reply: Reply) => setup({ game_events: reply }).store.done(CAMPAIGN, KEY);
    await expect(done(failing)).rejects.toThrow('record lookup failed');
    await expect(done(failingWith([]))).rejects.toThrow('record lookup failed');
    await expect(done(ok(null))).rejects.toThrow('record lookup failed');
  });
});

describe('writing a rest', () => {
  test('is one call with the boards, the sheets, what is spent and the line, in the shape the database reads', async () => {
    const { store, calls } = setup({ rest_apply: ok({ applied: true, day: 5 }) });
    expect(await store.apply(WRITE)).toStrictEqual({ applied: true, day: 5 });
    expect(calls).toHaveLength(1);
    expect(rpcArgs(calls)).toStrictEqual({
      p_campaign: CAMPAIGN,
      p_request_key: KEY,
      p_day: 4,
      p_boards: [
        { id: BOARD_A, version: 7, tokens: [{ id: 't1', exhaustion: 1 }, { id: 't2' }] },
        { id: BOARD_B, version: 3, tokens: [] },
      ],
      p_sheets: [
        { character_id: ALDARA, updated_at: 'stamp', current: 30, temporary: 0 },
        { character_id: MULA, updated_at: 'stamp-2' },
        { character_id: 'only-current', updated_at: 's', current: 4 },
        { character_id: 'only-temporary', updated_at: 's', temporary: 0 },
      ],
      p_wear: [{ character_id: ALDARA, spent_hit_dice: {} }],
      p_event: {
        actor_kind: 'person',
        actor_user_id: 'u1',
        actor_seat_id: null,
        kind: 'rest',
        visibility: 'all',
        body: { what: 'long', day: 4, who: [{ name: 'Aldara', hp: 25 }] },
      },
    });
  });

  test('carries what the day took from the equipment and what the characters count, in the shape the database reads', async () => {
    const { store, calls } = setup({ rest_apply: ok({ applied: true, day: 5 }) });
    await store.apply({
      ...WRITE,
      sheets: [
        { characterId: ALDARA, updatedAt: 'stamp', take: { rations: 2 } },
        { characterId: MULA, updatedAt: 'stamp-2' },
      ],
      wear: [
        {
          characterId: ALDARA,
          needs: { daysWithoutFood: 1, hungerLevels: 2, thirstLevels: 3, emptyWaterskins: 4 },
        },
        { characterId: MULA, spentHitDice: { '8': 1 } },
      ],
    });
    expect(rpcArgs(calls)).toMatchObject({
      p_sheets: [
        { character_id: ALDARA, updated_at: 'stamp', take: { rations: 2 } },
        { character_id: MULA, updated_at: 'stamp-2' },
      ],
      p_wear: [
        {
          character_id: ALDARA,
          days_without_food: 1,
          hunger_levels: 2,
          thirst_levels: 3,
          empty_waterskins: 4,
        },
        { character_id: MULA, spent_hit_dice: { '8': 1 } },
      ],
    });
    const wear = (rpcArgs(calls) as { p_wear: object[] }).p_wear;
    expect(wear[0]).not.toHaveProperty('spent_hit_dice');
    expect(wear[1]).not.toHaveProperty('days_without_food');
  });

  test('carries the nights without a long rest, as the database reads them', async () => {
    const { store, calls } = setup({ rest_apply: ok({ applied: true, day: 5 }) });
    await store.apply({
      ...WRITE,
      wear: [
        { characterId: ALDARA, sleeplessNights: 0 },
        { characterId: MULA, spentHitDice: { '8': 1 } },
      ],
    });
    const wear = (rpcArgs(calls) as { p_wear: object[] }).p_wear;
    expect(wear).toStrictEqual([
      { character_id: ALDARA, sleepless_nights: 0 },
      { character_id: MULA, spent_hit_dice: { '8': 1 } },
    ]);
  });

  test('names a seat as the actor when a companion asks', async () => {
    const { store, calls } = setup({ rest_apply: ok({ applied: true, day: 5 }) });
    await store.apply({
      ...WRITE,
      event: { ...WRITE.event, actor: { kind: 'companion', seatId: 's1' } },
    });
    expect(rpcArgs(calls)).toMatchObject({
      p_event: { actor_kind: 'companion', actor_user_id: null, actor_seat_id: 's1' },
    });
    const ai = setup({ rest_apply: ok({ applied: true, day: 5 }) });
    await ai.store.apply({ ...WRITE, event: { ...WRITE.event, actor: { kind: 'ai_gm' } } });
    expect(rpcArgs(ai.calls)).toMatchObject({
      p_event: { actor_kind: 'ai_gm', actor_user_id: null, actor_seat_id: null },
    });
  });

  test.each(['replayed', 'combat_running', 'day_moved', 'stale'] as const)(
    'says %s',
    async (reason) => {
      const { store } = setup({ rest_apply: ok({ applied: false, reason }) });
      expect(await store.apply(WRITE)).toStrictEqual({ applied: false, reason });
    },
  );

  test.each([
    ['fails', failing],
    ['says nothing', ok(null)],
    ['says an answer it does not know', ok({ applied: false, reason: 'because' })],
    ['says it applied without a day', ok({ applied: true })],
    ['says it did not without a reason', ok({ applied: false })],
  ])('throws when the database %s', async (_, reply) => {
    await expect(setup({ rest_apply: reply }).store.apply(WRITE)).rejects.toThrow(
      'rest apply failed',
    );
  });
});

describe('opening a short rest', () => {
  test('is one call with the window and the line, in the shape the database reads', async () => {
    const { store, calls } = setup({ rest_short: ok({ applied: true }) });
    expect(await store.openShort(SHORT)).toStrictEqual({ applied: true });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[1]).toBe('rest_short');
    expect(rpcArgs(calls)).toStrictEqual({
      p_campaign: CAMPAIGN,
      p_request_key: KEY,
      p_day: 4,
      p_window: [ALDARA, MULA],
      p_event: {
        actor_kind: 'person',
        actor_user_id: 'u1',
        actor_seat_id: null,
        kind: 'rest',
        visibility: 'all',
        body: { what: 'short', day: 4, who: [{ name: 'Aldara' }], interrupted: true },
      },
    });
  });

  test.each(['replayed', 'combat_running', 'day_moved'] as const)('says %s', async (reason) => {
    const { store } = setup({ rest_short: ok({ applied: false, reason }) });
    expect(await store.openShort(SHORT)).toStrictEqual({ applied: false, reason });
  });

  test.each([
    ['fails', failing],
    ['says nothing', ok(null)],
    ['says an answer it does not know', ok({ applied: false, reason: 'stale' })],
    ['says it did not without a reason', ok({ applied: false })],
  ])('throws when the database %s', async (_, reply) => {
    await expect(setup({ rest_short: reply }).store.openShort(SHORT)).rejects.toThrow(
      'short rest failed',
    );
  });
});

describe('spending a hit die', () => {
  test('is one call with the character, the die, its limits and the line, in the shape the database reads', async () => {
    const { store, calls } = setup({ rest_spend: ok({ spent: true, healed: 4 }) });
    expect(await store.spend(SPEND)).toStrictEqual({ spent: true, healed: 4 });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[1]).toBe('rest_spend');
    expect(rpcArgs(calls)).toStrictEqual({
      p_campaign: CAMPAIGN,
      p_request_key: KEY,
      p_character: ALDARA,
      p_sides: 8,
      p_limit: 3,
      p_heal: 6,
      p_max: 30,
      p_event: {
        actor_kind: 'person',
        actor_user_id: 'u1',
        actor_seat_id: null,
        kind: 'rest',
        visibility: 'gm',
        body: { what: 'spent', day: 4, who: [{ name: 'Aldara', die: 8 }] },
      },
    });
  });

  test.each(['replayed', 'closed', 'unfit'] as const)('says %s', async (reason) => {
    const { store } = setup({ rest_spend: ok({ spent: false, reason }) });
    expect(await store.spend(SPEND)).toStrictEqual({ spent: false, reason });
  });

  test.each([
    ['fails', failing],
    ['says nothing', ok(null)],
    ['says an answer it does not know', ok({ spent: false, reason: 'because' })],
    ['says it spent without what it healed', ok({ spent: true })],
    ['says it did not without a reason', ok({ spent: false })],
  ])('throws when the database %s', async (_, reply) => {
    await expect(setup({ rest_spend: reply }).store.spend(SPEND)).rejects.toThrow('spend failed');
  });
});

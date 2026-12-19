import { describe, expect, test } from 'vitest';
import {
  createServerMembership,
  createServerRevealStore,
  createServerRollSecrets,
  createServerRollStore,
  createServerSettings,
  type ServerRollsApi,
} from '../../../src/infrastructure/supabase/serverRollStore';
import type {
  NewHiddenRoll,
  NewRoll,
  RollRow,
  RollSecretRow,
} from '../../../src/server/dice/ports';

const CAMPAIGN = 'a0000000-0000-4000-8000-000000000001';
const KEY = 'b0000000-0000-4000-8000-000000000002';

const NEW_ROLL = {
  campaign_id: CAMPAIGN,
  actor_id: 'ana',
  request_key: KEY,
} as NewRoll;
const ROW = { ...NEW_ROLL, id: 'r1', created_at: 'now' } as RollRow;

type Reply = { data: unknown; error: { code?: string } | null };

function fakeApi(reply: Reply) {
  const calls: unknown[][] = [];
  const record = (...call: unknown[]) => {
    calls.push(call);
    return query;
  };
  const query = {
    select: (...args: unknown[]) => record('select', ...args),
    eq: (...args: unknown[]) => record('eq', ...args),
    insert: (...args: unknown[]) => record('insert', ...args),
    maybeSingle: async () => reply,
    single: async () => reply,
  };
  const api = {
    from: (table: string) => record('from', table),
    rpc: async (...args: unknown[]) => {
      calls.push(['rpc', ...args]);
      return reply;
    },
  } as unknown as ServerRollsApi;
  return { api, calls };
}

describe('findByKey', () => {
  test('asks for the row of that campaign and key', async () => {
    const { api, calls } = fakeApi({ data: ROW, error: null });
    expect(await createServerRollStore(api).findByKey(CAMPAIGN, KEY)).toBe(ROW);
    expect(calls).toStrictEqual([
      ['from', 'rolls'],
      ['select', '*'],
      ['eq', 'campaign_id', CAMPAIGN],
      ['eq', 'request_key', KEY],
    ]);
  });

  test('gives null when there is none', async () => {
    const { api } = fakeApi({ data: null, error: null });
    expect(await createServerRollStore(api).findByKey(CAMPAIGN, KEY)).toBeNull();
  });

  test('throws, without the database error, when the lookup fails', async () => {
    const { api } = fakeApi({ data: null, error: { code: 'XX000' } });
    await expect(createServerRollStore(api).findByKey(CAMPAIGN, KEY)).rejects.toThrow(
      'rolls lookup failed',
    );
  });
});

describe('insert', () => {
  test('inserts the roll and gives back the stored row', async () => {
    const { api, calls } = fakeApi({ data: ROW, error: null });
    expect(await createServerRollStore(api).insert(NEW_ROLL)).toStrictEqual({
      ok: true,
      roll: ROW,
    });
    expect(calls).toStrictEqual([['from', 'rolls'], ['insert', NEW_ROLL], ['select']]);
  });

  test.each([
    ['23505', 'duplicate'],
    ['53400', 'rate_limited'],
    ['54000', 'campaign_full'],
    ['42501', 'forbidden'],
    ['XX000', 'unavailable'],
    [undefined, 'unavailable'],
  ])('maps the database code %s to %s', async (code, error) => {
    const { api } = fakeApi({ data: null, error: code === undefined ? {} : { code } });
    expect(await createServerRollStore(api).insert(NEW_ROLL)).toStrictEqual({ ok: false, error });
  });

  test('is unavailable if there is neither a row nor an error', async () => {
    const { api } = fakeApi({ data: null, error: null });
    expect(await createServerRollStore(api).insert(NEW_ROLL)).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

const HIDDEN = { ...NEW_ROLL, id: 'r2', commitment: 'c' } as NewHiddenRoll;
const SECRET = { roll_id: 'r2', salt: 's' } as RollSecretRow;

describe('insertHidden', () => {
  test('stores the sealed roll and its secret in one call and gives back the row', async () => {
    const { api, calls } = fakeApi({ data: ROW, error: null });
    expect(await createServerRollStore(api).insertHidden(HIDDEN, SECRET)).toStrictEqual({
      ok: true,
      roll: ROW,
    });
    expect(calls).toStrictEqual([
      ['rpc', 'insert_hidden_roll', { p_roll: HIDDEN, p_secret: SECRET }],
    ]);
  });

  test.each([
    ['23505', 'duplicate'],
    ['53400', 'rate_limited'],
    ['54000', 'campaign_full'],
    ['42501', 'forbidden'],
    ['XX000', 'unavailable'],
    [undefined, 'unavailable'],
  ])('maps the database code %s to %s', async (code, error) => {
    const { api } = fakeApi({ data: null, error: code === undefined ? {} : { code } });
    expect(await createServerRollStore(api).insertHidden(HIDDEN, SECRET)).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('is unavailable if there is neither a row nor an error', async () => {
    const { api } = fakeApi({ data: null, error: null });
    expect(await createServerRollStore(api).insertHidden(HIDDEN, SECRET)).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('reveal', () => {
  test('asks the database to reveal the roll for that person and gives back the row', async () => {
    const { api, calls } = fakeApi({ data: ROW, error: null });
    expect(await createServerRevealStore(api).reveal('r1', 'ana')).toStrictEqual({
      ok: true,
      roll: ROW,
    });
    expect(calls).toStrictEqual([['rpc', 'reveal_roll', { p_roll_id: 'r1', p_user_id: 'ana' }]]);
  });

  test.each([
    ['42501', 'forbidden'],
    ['XX000', 'unavailable'],
    [undefined, 'unavailable'],
  ])('maps the database code %s to %s', async (code, error) => {
    const { api } = fakeApi({ data: null, error: code === undefined ? {} : { code } });
    expect(await createServerRevealStore(api).reveal('r1', 'ana')).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('is unavailable if there is neither a row nor an error', async () => {
    const { api } = fakeApi({ data: null, error: null });
    expect(await createServerRevealStore(api).reveal('r1', 'ana')).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('membership', () => {
  test('is the role of the row for that campaign and person', async () => {
    const found = fakeApi({ data: { role: 'gm' }, error: null });
    expect(await createServerMembership(found.api).roleOf(CAMPAIGN, 'ana')).toBe('gm');
    expect(found.calls).toStrictEqual([
      ['from', 'campaign_members'],
      ['select', 'role'],
      ['eq', 'campaign_id', CAMPAIGN],
      ['eq', 'user_id', 'ana'],
    ]);
    const player = fakeApi({ data: { role: 'player' }, error: null });
    expect(await createServerMembership(player.api).roleOf(CAMPAIGN, 'dan')).toBe('player');
  });

  test('is null when there is no row', async () => {
    const missing = fakeApi({ data: null, error: null });
    expect(await createServerMembership(missing.api).roleOf(CAMPAIGN, 'ben')).toBeNull();
  });

  test('throws, without the database error, when the lookup fails', async () => {
    const { api } = fakeApi({ data: null, error: { code: 'XX000' } });
    await expect(createServerMembership(api).roleOf(CAMPAIGN, 'ana')).rejects.toThrow(
      'membership lookup failed',
    );
  });
});

describe('settings', () => {
  test('say whether the campaign allows physical dice, asking for that column of that campaign', async () => {
    const on = fakeApi({ data: { allow_physical_dice: true }, error: null });
    expect(await createServerSettings(on.api).allowsPhysicalDice(CAMPAIGN)).toBe(true);
    expect(on.calls).toStrictEqual([
      ['from', 'campaigns'],
      ['select', 'allow_physical_dice'],
      ['eq', 'id', CAMPAIGN],
    ]);
    const off = fakeApi({ data: { allow_physical_dice: false }, error: null });
    expect(await createServerSettings(off.api).allowsPhysicalDice(CAMPAIGN)).toBe(false);
  });

  test('say no for a campaign that is not there', async () => {
    const missing = fakeApi({ data: null, error: null });
    expect(await createServerSettings(missing.api).allowsPhysicalDice(CAMPAIGN)).toBe(false);
  });

  test('throw, without the database error, when the lookup fails', async () => {
    const { api } = fakeApi({ data: null, error: { code: 'XX000' } });
    await expect(createServerSettings(api).allowsPhysicalDice(CAMPAIGN)).rejects.toThrow(
      'campaign lookup failed',
    );
  });
});

describe('the secret of a sealed roll', () => {
  test('is read by the id of its roll, in the columns of the row', async () => {
    const { api, calls } = fakeApi({ data: { roll_id: 'r1' }, error: null });
    expect(await createServerRollSecrets(api).secretOf('r1')).toStrictEqual({ roll_id: 'r1' });
    expect(calls).toStrictEqual([
      ['from', 'roll_secrets'],
      ['select', 'roll_id, outcome, outcome_text, total, success, salt'],
      ['eq', 'roll_id', 'r1'],
    ]);
  });

  test('is none when the roll has no secret', async () => {
    const { api } = fakeApi({ data: null, error: null });
    expect(await createServerRollSecrets(api).secretOf('r1')).toBeNull();
  });

  test('fails when it cannot be read, so a roll is never taken for one without a secret', async () => {
    const { api } = fakeApi({ data: null, error: { code: 'x' } });
    await expect(createServerRollSecrets(api).secretOf('r1')).rejects.toThrow(
      'roll secret lookup failed',
    );
  });
});

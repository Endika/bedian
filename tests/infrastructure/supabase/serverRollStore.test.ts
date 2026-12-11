import { describe, expect, test } from 'vitest';
import {
  createServerMembership,
  createServerRollStore,
  type ServerRollsApi,
} from '../../../src/infrastructure/supabase/serverRollStore';
import type { NewRoll, RollRow } from '../../../src/server/dice/ports';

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
    ['42501', 'unavailable'],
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

describe('membership', () => {
  test('is a row for that campaign and person', async () => {
    const found = fakeApi({ data: { user_id: 'ana' }, error: null });
    expect(await createServerMembership(found.api).isMember(CAMPAIGN, 'ana')).toBe(true);
    expect(found.calls).toStrictEqual([
      ['from', 'campaign_members'],
      ['select', 'user_id'],
      ['eq', 'campaign_id', CAMPAIGN],
      ['eq', 'user_id', 'ana'],
    ]);
    const missing = fakeApi({ data: null, error: null });
    expect(await createServerMembership(missing.api).isMember(CAMPAIGN, 'ben')).toBe(false);
  });

  test('throws, without the database error, when the lookup fails', async () => {
    const { api } = fakeApi({ data: null, error: { code: 'XX000' } });
    await expect(createServerMembership(api).isMember(CAMPAIGN, 'ana')).rejects.toThrow(
      'membership lookup failed',
    );
  });
});

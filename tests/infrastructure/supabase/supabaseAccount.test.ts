import { describe, expect, test } from 'vitest';
import { createSupabaseAccount } from '../../../src/infrastructure/supabase/supabaseAccount';
import { createFakeAccountApi } from '../../fakes/fakeSupabaseApis';

const row = { display_name: 'ana', created_at: '2026-12-11T10:00:00Z' };
const user = { id: 'u1', email: 'ana@example.com' };

describe('the colour of the dice', () => {
  test('reads it apart from the profile, null being the default', async () => {
    const api = createFakeAccountApi({ dieRow: { die_color: 'azure' } });
    expect(await createSupabaseAccount(api).getDieColor('u1')).toStrictEqual({
      ok: true,
      dieColor: 'azure',
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'select',
        args: { table: 'profiles', columns: 'die_color', column: 'id', value: 'u1' },
      },
    ]);
    const none = createFakeAccountApi({ dieRow: { die_color: null } });
    expect(await createSupabaseAccount(none).getDieColor('u1')).toStrictEqual({
      ok: true,
      dieColor: null,
    });
  });

  test('fails when the profile is missing or the column is not there yet', async () => {
    expect(
      await createSupabaseAccount(createFakeAccountApi({ dieRow: null })).getDieColor('u1'),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const old = createFakeAccountApi({ selectError: { code: '42703' } });
    expect(await createSupabaseAccount(old).getDieColor('u1')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('writes it to the own profile, and reports a refusal', async () => {
    const api = createFakeAccountApi();
    expect(await createSupabaseAccount(api).updateDieColor('u1', 'rose')).toStrictEqual({
      ok: true,
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'update',
        args: { table: 'profiles', values: { die_color: 'rose' }, column: 'id', value: 'u1' },
      },
    ]);
    const denied = createFakeAccountApi({ updateError: { code: '42501' } });
    expect(await createSupabaseAccount(denied).updateDieColor('u1', null)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('getProfile', () => {
  test('reads the profile of the user', async () => {
    const api = createFakeAccountApi({ row });
    expect(await createSupabaseAccount(api).getProfile('u1')).toStrictEqual({
      ok: true,
      profile: { displayName: 'ana', createdAt: '2026-12-11T10:00:00Z' },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'select',
        args: { table: 'profiles', columns: 'display_name, created_at', column: 'id', value: 'u1' },
      },
    ]);
  });

  test('maps errors and thrown failures', async () => {
    const denied = createFakeAccountApi({ selectError: { code: '42501' } });
    expect(await createSupabaseAccount(denied).getProfile('u1')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const offline = createFakeAccountApi({ selectThrows: new TypeError('x') });
    expect(await createSupabaseAccount(offline).getProfile('u1')).toStrictEqual({
      ok: false,
      error: 'network',
    });
    const wrapped = createFakeAccountApi({ selectError: { message: 'TypeError: fetch failed' } });
    expect(await createSupabaseAccount(wrapped).getProfile('u1')).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('updateDisplayName', () => {
  test('updates only the row of the user', async () => {
    const api = createFakeAccountApi();
    expect(await createSupabaseAccount(api).updateDisplayName('u1', 'Ana')).toStrictEqual({
      ok: true,
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'update',
        args: { table: 'profiles', values: { display_name: 'Ana' }, column: 'id', value: 'u1' },
      },
    ]);
  });
});

describe('deleteOwnAccount', () => {
  test('calls the function and clears the local session', async () => {
    const api = createFakeAccountApi();
    expect(await createSupabaseAccount(api).deleteOwnAccount()).toStrictEqual({ ok: true });
    expect(api.calls).toStrictEqual([
      { method: 'invoke', args: { name: 'assets/delete-account', options: { body: {} } } },
      { method: 'signOut', args: { scope: 'local' } },
    ]);
  });

  test('maps a thrown network failure', async () => {
    const api = createFakeAccountApi({ invokeThrows: new TypeError('x') });
    expect(await createSupabaseAccount(api).deleteOwnAccount()).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });

  test('a function that cannot be reached is a network failure and keeps the session', async () => {
    const api = createFakeAccountApi({ invokeError: { name: 'FunctionsFetchError' } });
    expect(await createSupabaseAccount(api).deleteOwnAccount()).toStrictEqual({
      ok: false,
      error: 'network',
    });
    expect(api.calls.map((call) => call.method)).toStrictEqual(['invoke']);
  });
});

describe('exportOwnData', () => {
  test('joins the email, the profile and the colour of the dice', async () => {
    const api = createFakeAccountApi({ user, row, dieRow: { die_color: 'azure' } });
    expect(await createSupabaseAccount(api).exportOwnData()).toStrictEqual({
      ok: true,
      data: {
        userId: 'u1',
        email: 'ana@example.com',
        displayName: 'ana',
        createdAt: '2026-12-11T10:00:00Z',
        dieColor: 'azure',
      },
    });
  });

  test('uses an empty email when the user has none', async () => {
    const api = createFakeAccountApi({ user: { id: 'u1' }, row });
    const result = await createSupabaseAccount(api).exportOwnData();
    expect(result.ok && result.data.email).toBe('');
  });

  test('fails when reading the user fails', async () => {
    const offline = createFakeAccountApi({ user, userError: new TypeError('x') });
    expect(await createSupabaseAccount(offline).exportOwnData()).toStrictEqual({
      ok: false,
      error: 'network',
    });
    const thrown = createFakeAccountApi({ getUserThrows: new TypeError('x') });
    expect(await createSupabaseAccount(thrown).exportOwnData()).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });

  test('fails when the profile cannot be read', async () => {
    const api = createFakeAccountApi({ user, row: null });
    expect(await createSupabaseAccount(api).exportOwnData()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

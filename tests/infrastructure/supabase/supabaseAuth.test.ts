import { describe, expect, test } from 'vitest';
import { createSupabaseAuth } from '../../../src/infrastructure/supabase/supabaseAuth';
import { createFakeAuthApi } from '../../fakes/fakeSupabaseApis';

const REDIRECT = 'https://example.org/bedian/';
const session = { user: { id: 'u1', email: 'ana@example.com' } };

describe('signIn', () => {
  test('returns the session and forwards the credentials', async () => {
    const api = createFakeAuthApi({ signIn: { data: { session } } });
    const result = await createSupabaseAuth(api, REDIRECT).signIn('ana@example.com', 'secret123');
    expect(result).toStrictEqual({ ok: true, session: { userId: 'u1', email: 'ana@example.com' } });
    expect(api.calls).toStrictEqual([
      {
        method: 'signInWithPassword',
        args: { email: 'ana@example.com', password: 'secret123' },
      },
    ]);
  });

  test('uses an empty email when the user has none', async () => {
    const api = createFakeAuthApi({ signIn: { data: { session: { user: { id: 'u2' } } } } });
    const result = await createSupabaseAuth(api, REDIRECT).signIn('a', 'b');
    expect(result).toStrictEqual({ ok: true, session: { userId: 'u2', email: '' } });
  });

  test('maps wrong credentials', async () => {
    const api = createFakeAuthApi({
      signIn: { error: { status: 400, code: 'invalid_credentials' } },
    });
    expect(await createSupabaseAuth(api, REDIRECT).signIn('a', 'b')).toStrictEqual({
      ok: false,
      error: 'invalid_credentials',
    });
  });

  test('maps an unconfirmed email', async () => {
    const api = createFakeAuthApi({ signIn: { error: { code: 'email_not_confirmed' } } });
    expect(await createSupabaseAuth(api, REDIRECT).signIn('a', 'b')).toStrictEqual({
      ok: false,
      error: 'email_not_confirmed',
    });
  });

  test('maps a thrown fetch failure to network', async () => {
    const api = createFakeAuthApi({ signIn: { throws: new TypeError('Failed to fetch') } });
    expect(await createSupabaseAuth(api, REDIRECT).signIn('a', 'b')).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });

  test('reports unknown when there is neither error nor session', async () => {
    const api = createFakeAuthApi();
    expect(await createSupabaseAuth(api, REDIRECT).signIn('a', 'b')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('signUp', () => {
  test('asks for confirmation when no session comes back, and sends the redirect', async () => {
    const api = createFakeAuthApi();
    const result = await createSupabaseAuth(api, REDIRECT).signUp('ana@example.com', 'secret123');
    expect(result).toStrictEqual({ ok: true, needsConfirmation: true });
    expect(api.calls).toStrictEqual([
      {
        method: 'signUp',
        args: {
          email: 'ana@example.com',
          password: 'secret123',
          options: { emailRedirectTo: REDIRECT },
        },
      },
    ]);
  });

  test('returns the session when confirmation is not required', async () => {
    const api = createFakeAuthApi({ signUp: { data: { session } } });
    expect(await createSupabaseAuth(api, REDIRECT).signUp('a', 'b')).toStrictEqual({
      ok: true,
      session: { userId: 'u1', email: 'ana@example.com' },
    });
  });

  test('does not reveal an already registered email', async () => {
    for (const code of ['user_already_exists', 'email_exists']) {
      const api = createFakeAuthApi({ signUp: { error: { code } } });
      expect(await createSupabaseAuth(api, REDIRECT).signUp('a', 'b')).toStrictEqual({
        ok: true,
        needsConfirmation: true,
      });
    }
  });

  test('maps other errors', async () => {
    const weak = createFakeAuthApi({ signUp: { error: { code: 'weak_password' } } });
    expect(await createSupabaseAuth(weak, REDIRECT).signUp('a', 'b')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const offline = createFakeAuthApi({ signUp: { throws: new TypeError('x') } });
    expect(await createSupabaseAuth(offline, REDIRECT).signUp('a', 'b')).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('signInWithGoogle', () => {
  test('starts the OAuth flow with the redirect', async () => {
    const api = createFakeAuthApi();
    await createSupabaseAuth(api, REDIRECT).signInWithGoogle();
    expect(api.calls).toStrictEqual([
      {
        method: 'signInWithOAuth',
        args: { provider: 'google', options: { redirectTo: REDIRECT } },
      },
    ]);
  });

  test('throws when supabase reports an error', async () => {
    const failure = { code: 'oauth_failed' };
    const api = createFakeAuthApi({ oauth: { error: failure } });
    await expect(createSupabaseAuth(api, REDIRECT).signInWithGoogle()).rejects.toBe(failure);
  });
});

test('signOut calls supabase', async () => {
  const api = createFakeAuthApi();
  await createSupabaseAuth(api, REDIRECT).signOut();
  expect(api.calls).toStrictEqual([{ method: 'signOut', args: undefined }]);
});

describe('onSessionChange', () => {
  test('maps sessions, signed out as null, and unsubscribes', () => {
    const api = createFakeAuthApi();
    const seen: unknown[] = [];
    const stop = createSupabaseAuth(api, REDIRECT).onSessionChange((s) => seen.push(s));
    api.emit(session);
    api.emit(null);
    expect(seen).toStrictEqual([{ userId: 'u1', email: 'ana@example.com' }, null]);
    expect(api.unsubscribed()).toBe(0);
    stop();
    expect(api.unsubscribed()).toBe(1);
  });
});

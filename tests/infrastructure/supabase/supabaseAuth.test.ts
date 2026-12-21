import { describe, expect, test } from 'vitest';
import { createSupabaseAuth } from '../../../src/infrastructure/supabase/supabaseAuth';
import { createFakeAuthApi } from '../../fakes/fakeSupabaseApis';

const REDIRECT = 'https://example.org/bedian/';
const RECOVERY = 'https://example.org/bedian/restablecer';
const session = { user: { id: 'u1', email: 'ana@example.com' } };

describe('signIn', () => {
  test('returns the session and forwards the credentials', async () => {
    const api = createFakeAuthApi({ signIn: { data: { session } } });
    const result = await createSupabaseAuth(api, REDIRECT, RECOVERY).signIn(
      'ana@example.com',
      'secret123',
    );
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
    const result = await createSupabaseAuth(api, REDIRECT, RECOVERY).signIn('a', 'b');
    expect(result).toStrictEqual({ ok: true, session: { userId: 'u2', email: '' } });
  });

  test('maps wrong credentials', async () => {
    const api = createFakeAuthApi({
      signIn: { error: { status: 400, code: 'invalid_credentials' } },
    });
    expect(await createSupabaseAuth(api, REDIRECT, RECOVERY).signIn('a', 'b')).toStrictEqual({
      ok: false,
      error: 'invalid_credentials',
    });
  });

  test('maps an unconfirmed email', async () => {
    const api = createFakeAuthApi({ signIn: { error: { code: 'email_not_confirmed' } } });
    expect(await createSupabaseAuth(api, REDIRECT, RECOVERY).signIn('a', 'b')).toStrictEqual({
      ok: false,
      error: 'email_not_confirmed',
    });
  });

  test('maps a thrown fetch failure to network', async () => {
    const api = createFakeAuthApi({ signIn: { throws: new TypeError('Failed to fetch') } });
    expect(await createSupabaseAuth(api, REDIRECT, RECOVERY).signIn('a', 'b')).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });

  test('reports unknown when there is neither error nor session', async () => {
    const api = createFakeAuthApi();
    expect(await createSupabaseAuth(api, REDIRECT, RECOVERY).signIn('a', 'b')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('captcha token', () => {
  test('is forwarded to sign in, sign up and password reset', async () => {
    const api = createFakeAuthApi({ signIn: { data: { session } } });
    const auth = createSupabaseAuth(api, REDIRECT, RECOVERY);
    await auth.signIn('a', 'b', 'tok');
    await auth.signUp('a', 'b', 'tok');
    await auth.requestPasswordReset('a', 'tok');
    expect(api.calls.map((call) => call.args)).toStrictEqual([
      { email: 'a', password: 'b', options: { captchaToken: 'tok' } },
      { email: 'a', password: 'b', options: { emailRedirectTo: REDIRECT, captchaToken: 'tok' } },
      { email: 'a', options: { redirectTo: RECOVERY, captchaToken: 'tok' } },
    ]);
  });

  test('maps a failed check', async () => {
    const api = createFakeAuthApi({ signIn: { error: { code: 'captcha_failed' } } });
    expect(await createSupabaseAuth(api, REDIRECT, RECOVERY).signIn('a', 'b', 'x')).toStrictEqual({
      ok: false,
      error: 'captcha_failed',
    });
  });
});

describe('signUp', () => {
  test('asks for confirmation when no session comes back, and sends the redirect', async () => {
    const api = createFakeAuthApi();
    const result = await createSupabaseAuth(api, REDIRECT, RECOVERY).signUp(
      'ana@example.com',
      'secret123',
    );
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
    expect(await createSupabaseAuth(api, REDIRECT, RECOVERY).signUp('a', 'b')).toStrictEqual({
      ok: true,
      session: { userId: 'u1', email: 'ana@example.com' },
    });
  });

  test('does not reveal an already registered email', async () => {
    for (const code of ['user_already_exists', 'email_exists']) {
      const api = createFakeAuthApi({ signUp: { error: { code } } });
      expect(await createSupabaseAuth(api, REDIRECT, RECOVERY).signUp('a', 'b')).toStrictEqual({
        ok: true,
        needsConfirmation: true,
      });
    }
  });

  test('maps other errors', async () => {
    const weak = createFakeAuthApi({ signUp: { error: { code: 'weak_password' } } });
    expect(await createSupabaseAuth(weak, REDIRECT, RECOVERY).signUp('a', 'b')).toStrictEqual({
      ok: false,
      error: 'weak_password',
    });
    const offline = createFakeAuthApi({ signUp: { throws: new TypeError('x') } });
    expect(await createSupabaseAuth(offline, REDIRECT, RECOVERY).signUp('a', 'b')).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('signInWithGoogle', () => {
  test('starts the OAuth flow with the redirect', async () => {
    const api = createFakeAuthApi();
    await createSupabaseAuth(api, REDIRECT, RECOVERY).signInWithGoogle();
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
    await expect(createSupabaseAuth(api, REDIRECT, RECOVERY).signInWithGoogle()).rejects.toBe(
      failure,
    );
  });
});

test('signOut calls supabase', async () => {
  const api = createFakeAuthApi();
  await createSupabaseAuth(api, REDIRECT, RECOVERY).signOut();
  expect(api.calls).toStrictEqual([{ method: 'signOut', args: undefined }]);
});

describe('onSessionChange', () => {
  test('maps sessions, signed out as null, and unsubscribes', () => {
    const api = createFakeAuthApi();
    const seen: unknown[] = [];
    const stop = createSupabaseAuth(api, REDIRECT, RECOVERY).onSessionChange((s) => seen.push(s));
    api.emit(session);
    api.emit(null);
    expect(seen).toStrictEqual([{ userId: 'u1', email: 'ana@example.com' }, null]);
    expect(api.unsubscribed()).toBe(0);
    stop();
    expect(api.unsubscribed()).toBe(1);
  });
});

describe('requestPasswordReset', () => {
  test('sends the recovery redirect and answers ok', async () => {
    const api = createFakeAuthApi();
    const result = await createSupabaseAuth(api, REDIRECT, RECOVERY).requestPasswordReset(
      'ana@example.com',
    );
    expect(result).toStrictEqual({ ok: true });
    expect(api.calls).toStrictEqual([
      {
        method: 'resetPasswordForEmail',
        args: { email: 'ana@example.com', options: { redirectTo: RECOVERY } },
      },
    ]);
  });

  test('maps the email rate limit and a dropped connection', async () => {
    const limited = createFakeAuthApi({ reset: { error: { code: 'over_email_send_rate_limit' } } });
    expect(
      await createSupabaseAuth(limited, REDIRECT, RECOVERY).requestPasswordReset('a'),
    ).toStrictEqual({ ok: false, error: 'too_many_requests' });
    const offline = createFakeAuthApi({ reset: { throws: new TypeError('x') } });
    expect(
      await createSupabaseAuth(offline, REDIRECT, RECOVERY).requestPasswordReset('a'),
    ).toStrictEqual({ ok: false, error: 'network' });
  });
});

describe('updatePassword', () => {
  test('sends the password and answers ok', async () => {
    const api = createFakeAuthApi();
    expect(
      await createSupabaseAuth(api, REDIRECT, RECOVERY).updatePassword('new-secret1'),
    ).toStrictEqual({ ok: true });
    expect(api.calls).toStrictEqual([{ method: 'updateUser', args: { password: 'new-secret1' } }]);
  });

  test('maps the failures people can act on', async () => {
    const cases = [
      [{ code: 'same_password' }, 'same_password'],
      [{ code: 'weak_password' }, 'weak_password'],
      [{ name: 'AuthSessionMissingError' }, 'session_expired'],
      [{ code: 'session_not_found' }, 'session_expired'],
    ] as const;
    for (const [error, expected] of cases) {
      const api = createFakeAuthApi({ update: { error } });
      expect(await createSupabaseAuth(api, REDIRECT, RECOVERY).updatePassword('x')).toStrictEqual({
        ok: false,
        error: expected,
      });
    }
  });
});

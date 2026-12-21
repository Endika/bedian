import type { AuthGateway, Session } from '../../src/application/auth/AuthGateway';

type FakeAuthOptions = {
  unconfirmed?: string[];
  offline?: boolean;
  autoConfirm?: boolean;
  googleFails?: boolean;
  hold?: Promise<void>;
  rateLimited?: boolean;
};

export type FakeAuth = AuthGateway & {
  calls: string[];
  tokens: (string | undefined)[];
  current(): Session | null;
  passwordOf(email: string): string | undefined;
};

export function createFakeAuth(
  users: Record<string, string>,
  options: FakeAuthOptions = {},
): FakeAuth {
  const registered = { ...users };
  const listeners = new Set<(s: Session | null) => void>();
  const calls: string[] = [];
  const tokens: (string | undefined)[] = [];
  let session: Session | null = null;

  const setSession = (next: Session | null) => {
    session = next;
    for (const listener of listeners) listener(next);
  };

  return {
    calls,
    tokens,
    current: () => session,
    passwordOf: (email) => registered[email],

    async signIn(email, password, captchaToken) {
      calls.push(`signIn:${email}`);
      tokens.push(captchaToken);
      await options.hold;
      if (options.offline) return { ok: false, error: 'network' };
      if (registered[email] !== password) return { ok: false, error: 'invalid_credentials' };
      if (options.unconfirmed?.includes(email)) return { ok: false, error: 'email_not_confirmed' };
      const next = { userId: `user-${email}`, email };
      setSession(next);
      return { ok: true, session: next };
    },

    async signUp(email, password, captchaToken) {
      calls.push(`signUp:${email}`);
      tokens.push(captchaToken);
      await options.hold;
      if (options.offline) return { ok: false, error: 'network' };
      if (email in registered) return { ok: true, needsConfirmation: true };
      registered[email] = password;
      if (!options.autoConfirm) return { ok: true, needsConfirmation: true };
      const next = { userId: `user-${email}`, email };
      setSession(next);
      return { ok: true, session: next };
    },

    async signInWithGoogle() {
      calls.push('google');
      if (options.googleFails) throw new Error('google down');
    },

    async signOut() {
      calls.push('signOut');
      setSession(null);
    },

    async requestPasswordReset(email, captchaToken) {
      calls.push(`reset:${email}`);
      tokens.push(captchaToken);
      await options.hold;
      if (options.offline) return { ok: false, error: 'network' };
      if (options.rateLimited) return { ok: false, error: 'too_many_requests' };
      return { ok: true };
    },

    async updatePassword(password) {
      calls.push(`updatePassword:${password}`);
      await options.hold;
      if (options.offline) return { ok: false, error: 'network' };
      if (!session) return { ok: false, error: 'session_expired' };
      if (registered[session.email] === password) return { ok: false, error: 'same_password' };
      registered[session.email] = password;
      return { ok: true };
    },

    onSessionChange(callback) {
      listeners.add(callback);
      callback(session);
      return () => {
        listeners.delete(callback);
      };
    },
  };
}

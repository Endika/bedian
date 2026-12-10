import type { AuthGateway, Session } from '../../src/application/auth/AuthGateway';

type FakeAuthOptions = {
  unconfirmed?: string[];
  offline?: boolean;
  autoConfirm?: boolean;
  googleFails?: boolean;
  hold?: Promise<void>;
};

export type FakeAuth = AuthGateway & {
  calls: string[];
  current(): Session | null;
};

export function createFakeAuth(
  users: Record<string, string>,
  options: FakeAuthOptions = {},
): FakeAuth {
  const registered = { ...users };
  const listeners = new Set<(s: Session | null) => void>();
  const calls: string[] = [];
  let session: Session | null = null;

  const setSession = (next: Session | null) => {
    session = next;
    for (const listener of listeners) listener(next);
  };

  return {
    calls,
    current: () => session,

    async signIn(email, password) {
      calls.push(`signIn:${email}`);
      await options.hold;
      if (options.offline) return { ok: false, error: 'network' };
      if (registered[email] !== password) return { ok: false, error: 'invalid_credentials' };
      if (options.unconfirmed?.includes(email)) return { ok: false, error: 'email_not_confirmed' };
      const next = { userId: `user-${email}`, email };
      setSession(next);
      return { ok: true, session: next };
    },

    async signUp(email, password) {
      calls.push(`signUp:${email}`);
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

    onSessionChange(callback) {
      listeners.add(callback);
      callback(session);
      return () => {
        listeners.delete(callback);
      };
    },
  };
}

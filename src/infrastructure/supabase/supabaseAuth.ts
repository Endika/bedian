import type {
  ActionResult,
  AuthGateway,
  AuthResult,
  Session,
  SignUpResult,
} from '../../application/auth/AuthGateway';
import {
  attempt as attemptOf,
  failure as failureOf,
  isExistingAccountError,
  mapAuthError,
} from './errors';

type User = { id: string; email?: string | undefined };
type AuthSession = { user: User };

export type SupabaseAuthApi = {
  signInWithPassword(credentials: {
    email: string;
    password: string;
  }): PromiseLike<{ data: { session: AuthSession | null }; error: unknown }>;
  signUp(credentials: {
    email: string;
    password: string;
    options: { emailRedirectTo: string };
  }): PromiseLike<{ data: { session: AuthSession | null }; error: unknown }>;
  signInWithOAuth(credentials: {
    provider: 'google';
    options: { redirectTo: string };
  }): PromiseLike<{ error: unknown }>;
  signOut(): PromiseLike<{ error: unknown }>;
  resetPasswordForEmail(
    email: string,
    options: { redirectTo: string },
  ): PromiseLike<{ error: unknown }>;
  updateUser(attributes: { password: string }): PromiseLike<{ error: unknown }>;
  onAuthStateChange(callback: (event: string, session: AuthSession | null) => void): {
    data: { subscription: { unsubscribe(): void } };
  };
};

function toSession(user: User): Session {
  return { userId: user.id, email: user.email ?? '' };
}

const failure = (error: unknown) => failureOf(error, mapAuthError);
const attempt = <T extends AuthResult | SignUpResult | ActionResult>(run: () => Promise<T>) =>
  attemptOf(run, mapAuthError);

const OK = { ok: true } as const;

export function createSupabaseAuth(
  api: SupabaseAuthApi,
  redirectTo: string,
  recoveryRedirectTo: string,
): AuthGateway {
  return {
    signIn: (email, password) =>
      attempt(async () => {
        const { data, error } = await api.signInWithPassword({ email, password });
        if (error) return failure(error);
        if (!data.session) return failure(undefined);
        return { ok: true, session: toSession(data.session.user) };
      }),

    signUp: (email, password) =>
      attempt(async () => {
        const { data, error } = await api.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (error && !isExistingAccountError(error)) return failure(error);
        if (!data.session) return { ok: true, needsConfirmation: true };
        return { ok: true, session: toSession(data.session.user) };
      }),

    async signInWithGoogle() {
      const { error } = await api.signInWithOAuth({ provider: 'google', options: { redirectTo } });
      if (error) throw error;
    },

    async signOut() {
      await api.signOut();
    },

    requestPasswordReset: (email) =>
      attempt(async () => {
        const { error } = await api.resetPasswordForEmail(email, {
          redirectTo: recoveryRedirectTo,
        });
        return error ? failure(error) : OK;
      }),

    updatePassword: (password) =>
      attempt(async () => {
        const { error } = await api.updateUser({ password });
        return error ? failure(error) : OK;
      }),

    onSessionChange(callback) {
      const { data } = api.onAuthStateChange((_event, session) =>
        callback(session ? toSession(session.user) : null),
      );
      return () => data.subscription.unsubscribe();
    },
  };
}

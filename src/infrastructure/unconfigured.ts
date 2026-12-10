import type { AccountGateway } from '../application/account/AccountGateway';
import type { AuthGateway } from '../application/auth/AuthGateway';

function noop(): void {}

const UNAVAILABLE = { ok: false, error: 'network' } as const;

export function createUnconfiguredAuth(): AuthGateway {
  return {
    signIn: async () => UNAVAILABLE,
    signUp: async () => UNAVAILABLE,
    signInWithGoogle: async () => {},
    signOut: async () => {},
    requestPasswordReset: async () => UNAVAILABLE,
    updatePassword: async () => UNAVAILABLE,
    onSessionChange(callback) {
      callback(null);
      return noop;
    },
  };
}

export function createUnconfiguredAccount(): AccountGateway {
  return {
    getProfile: async () => UNAVAILABLE,
    updateDisplayName: async () => UNAVAILABLE,
    deleteOwnAccount: async () => UNAVAILABLE,
    exportOwnData: async () => UNAVAILABLE,
  };
}

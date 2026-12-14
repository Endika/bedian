export const PENDING_INVITE_KEY = 'bedian:pending-invite';

/**
 * The token of an invitation while the person signs in and comes back. It lives in the tab only,
 * and in memory when the browser refuses storage.
 */
export function createPendingInvite(storage: Storage | null) {
  let memory: string | null = null;
  return {
    save(token: string): void {
      memory = token;
      try {
        // Stryker disable next-line OptionalChaining: equivalent, without storage the call throws and the catch falls back to memory the same way
        storage?.setItem(PENDING_INVITE_KEY, token);
      } catch {
        // Kept in memory.
      }
    },
    load(): string | null {
      try {
        // Stryker disable next-line OptionalChaining: equivalent, without storage the call throws and the catch falls back to memory the same way
        return storage?.getItem(PENDING_INVITE_KEY) ?? memory;
      } catch {
        return memory;
      }
    },
    clear(): void {
      memory = null;
      try {
        // Stryker disable next-line OptionalChaining: equivalent, without storage the call throws and the catch falls back to memory the same way
        storage?.removeItem(PENDING_INVITE_KEY);
      } catch {
        // Nothing more to clear.
      }
    },
  };
}

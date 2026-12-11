// Generated from src/server/auth.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type AuthApi = {
  getUser(jwt: string): PromiseLike<{
    data: { user: { id: string } | null };
    error: { status?: number } | null;
  }>;
};

/**
 * The id of the person a JWT belongs to, or null if Auth says the token is no session (a 4xx).
 * If Auth cannot answer (a 5xx, or no answer at all) it throws, so the caller answers 500 and not 401.
 */
export function createAuthenticator(auth: AuthApi) {
  return async (jwt: string): Promise<string | null> => {
    const { data, error } = await auth.getUser(jwt);
    if (error) {
      const status = error.status ?? 0;
      if (status >= 400 && status < 500) return null;
      throw new Error('auth unavailable');
    }
    return data.user?.id ?? null;
  };
}

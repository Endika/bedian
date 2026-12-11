// Generated from src/server/env.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type FunctionEnv = {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
  allowedOrigin: string;
};

const DEFAULT_ORIGIN = 'https://endika.github.io';

/** The first key of `SUPABASE_PUBLISHABLE_KEYS`, a JSON object or list; undefined if it is not usable. */
function firstPublishableKey(json: string | undefined): string | undefined {
  try {
    const parsed: unknown = JSON.parse(json ?? '');
    const first = Object.values(parsed as object)[0];
    return typeof first === 'string' && first !== '' ? first : undefined;
  } catch {
    return undefined;
  }
}

/** Reads what the function needs from the environment, or throws a message without any value in it. */
export function readFunctionEnv(get: (name: string) => string | undefined): FunctionEnv {
  const url = get('SUPABASE_URL');
  const anonKey = get('SUPABASE_ANON_KEY') || firstPublishableKey(get('SUPABASE_PUBLISHABLE_KEYS'));
  const serviceRoleKey = get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceRoleKey) throw new Error('missing function configuration');
  return { url, anonKey, serviceRoleKey, allowedOrigin: get('ALLOWED_ORIGIN') || DEFAULT_ORIGIN };
}

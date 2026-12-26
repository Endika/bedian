import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { type AuthApi, createAuthenticator } from '../_shared/src/server/auth.ts';
import { type FunctionEnv, readFunctionEnv } from '../_shared/src/server/env.ts';

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } };

function configured(name: string): FunctionEnv {
  try {
    return readFunctionEnv((variable) => Deno.env.get(variable));
  } catch {
    console.error(`${name}: the function is not configured`);
    throw new Error(`${name}: the function is not configured`);
  }
}

/** The project a function runs in, as the function `name` sees it. */
export function connect(name: string) {
  const { url, anonKey, serviceRoleKey, allowedOrigin } = configured(name);
  const service = createClient(url, serviceRoleKey, NO_SESSION);
  const authApiFor = (jwt: string): AuthApi =>
    createClient(url, anonKey, {
      ...NO_SESSION,
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    }).auth;
  return {
    allowedOrigin,
    /**
     * The client that bypasses row level security, as the slice of it a store takes. The structural check
     * of the generic query builder of supabase-js is too deep, as in the web client.
     */
    admin: <Api>(): Api => service as unknown as Api,
    authApiFor,
    authenticate: (jwt: string) => createAuthenticator(authApiFor(jwt))(jwt),
  };
}

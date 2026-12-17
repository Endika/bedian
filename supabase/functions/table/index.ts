import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import {
  createServerGameEventStore,
  type ServerGameLogApi,
} from '../_shared/src/infrastructure/supabase/serverGameLogStore.ts';
import {
  createServerMembership,
  type ServerRollsApi,
} from '../_shared/src/infrastructure/supabase/serverRollStore.ts';
import { createAuthenticator } from '../_shared/src/server/auth.ts';
import { readFunctionEnv } from '../_shared/src/server/env.ts';
import { createGameLogHttpHandler } from '../_shared/src/server/gamelog/gameLogHttp.ts';
import { createMessageHandler } from '../_shared/src/server/gamelog/messageHandler.ts';

let env: ReturnType<typeof readFunctionEnv>;
try {
  env = readFunctionEnv((name) => Deno.env.get(name));
} catch {
  console.error('table: the function is not configured');
  throw new Error('table: the function is not configured');
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
// The structural check of supabase-js's generic query builder is too deep, as in the web client.
const admin = createClient(env.url, env.serviceRoleKey, noSession);

Deno.serve(
  createGameLogHttpHandler({
    allowedOrigin: env.allowedOrigin,
    authenticate: (jwt) =>
      createAuthenticator(
        createClient(env.url, env.anonKey, {
          ...noSession,
          global: { headers: { Authorization: `Bearer ${jwt}` } },
        }).auth,
      )(jwt),
    say: createMessageHandler({
      store: createServerGameEventStore(admin as unknown as ServerGameLogApi),
      membership: createServerMembership(admin as unknown as ServerRollsApi),
    }),
  }),
);

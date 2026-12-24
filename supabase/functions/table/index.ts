import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { observing } from '../_runtime/observing.ts';
import {
  createServerGameEventStore,
  type ServerGameLogApi,
} from '../_shared/src/infrastructure/supabase/serverGameLogStore.ts';
import {
  createServerMembership,
  type ServerRollsApi,
} from '../_shared/src/infrastructure/supabase/serverRollStore.ts';
import {
  createServerSessionResumer,
  type ServerSessionResumerApi,
} from '../_shared/src/infrastructure/supabase/serverSessionResumer.ts';
import { createAuthenticator } from '../_shared/src/server/auth.ts';
import { answerWith, createEndpoint } from '../_shared/src/server/endpoint.ts';
import { readFunctionEnv } from '../_shared/src/server/env.ts';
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

const { onFault } = observing('table');

Deno.serve(
  createEndpoint({
    allowedOrigin: env.allowedOrigin,
    onFault,
    // A message is at most 2 000 characters, which is under 8 KiB of UTF-8 with the rest of the body.
    maxBodyBytes: 12_288,
    authenticate: (jwt) =>
      createAuthenticator(
        createClient(env.url, env.anonKey, {
          ...noSession,
          global: { headers: { Authorization: `Bearer ${jwt}` } },
        }).auth,
      )(jwt),
    handlers: answerWith(
      'event',
      createMessageHandler({
        store: createServerGameEventStore(admin as unknown as ServerGameLogApi),
        membership: createServerMembership(admin as unknown as ServerRollsApi),
        sessions: createServerSessionResumer(admin as unknown as ServerSessionResumerApi),
      }),
    ),
  }),
);

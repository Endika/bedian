import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { observing } from '../_runtime/observing.ts';
import { cryptoRng } from '../_shared/src/infrastructure/random/cryptoRng.ts';
import {
  createServerGameEventStore,
  type ServerGameLogApi,
} from '../_shared/src/infrastructure/supabase/serverGameLogStore.ts';
import {
  createServerMembership,
  createServerRevealStore,
  createServerRollStore,
  createServerSettings,
  type ServerRollsApi,
} from '../_shared/src/infrastructure/supabase/serverRollStore.ts';
import { createAuthenticator } from '../_shared/src/server/auth.ts';
import { createRevealHandler } from '../_shared/src/server/dice/revealHandler.ts';
import { createRollHandler } from '../_shared/src/server/dice/rollHandler.ts';
import { rollOrReveal } from '../_shared/src/server/dice/rollOrReveal.ts';
import { answerWith, createEndpoint } from '../_shared/src/server/endpoint.ts';
import { readFunctionEnv } from '../_shared/src/server/env.ts';
import { createRollEvents } from '../_shared/src/server/gamelog/rollEvents.ts';

let env: ReturnType<typeof readFunctionEnv>;
try {
  env = readFunctionEnv((name) => Deno.env.get(name));
} catch {
  console.error('roll: the function is not configured');
  throw new Error('roll: the function is not configured');
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
// The structural check of supabase-js's generic query builder is too deep, as in the web client.
const admin = createClient(env.url, env.serviceRoleKey, noSession) as unknown as ServerRollsApi;

const events = createRollEvents(createServerGameEventStore(admin as unknown as ServerGameLogApi));

const { onFault } = observing('roll');

Deno.serve(
  createEndpoint({
    allowedOrigin: env.allowedOrigin,
    onFault,
    maxBodyBytes: 4096,
    authenticate: (jwt) =>
      createAuthenticator(
        createClient(env.url, env.anonKey, {
          ...noSession,
          global: { headers: { Authorization: `Bearer ${jwt}` } },
        }).auth,
      )(jwt),
    handlers: rollOrReveal({
      roll: answerWith(
        'roll',
        createRollHandler({
          store: createServerRollStore(admin),
          membership: createServerMembership(admin),
          settings: createServerSettings(admin),
          events,
          rng: cryptoRng((array) => crypto.getRandomValues(array)),
          sha256: async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data)),
          newId: () => crypto.randomUUID(),
        }),
      ),
      reveal: answerWith(
        'roll',
        createRevealHandler({ store: createServerRevealStore(admin), events }),
      ),
    }),
  }),
);

import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import type { Sha256 } from '../_shared/src/domain/dice/commitment.ts';
import { srdRestFacts } from '../_shared/src/domain/mechanics/srd/restFacts.ts';
import { srdNeeds } from '../_shared/src/domain/mechanics/srd/srdNeeds.ts';
import { srdRest } from '../_shared/src/domain/mechanics/srd/srdRest.ts';
import { createSrdTableProfileSource } from '../_shared/src/infrastructure/character/srdProfileSource.ts';
import { createSrdRuleProfiles } from '../_shared/src/infrastructure/character/srdRuleProfiles.ts';
import { cryptoRng } from '../_shared/src/infrastructure/random/cryptoRng.ts';
import {
  createServerRoles,
  type ServerBoardApi,
} from '../_shared/src/infrastructure/supabase/serverBoardStore.ts';
import {
  createServerRestStore,
  type ServerRestApi,
} from '../_shared/src/infrastructure/supabase/serverRestStore.ts';
import {
  createServerMembership,
  createServerRollSecrets,
  createServerRollStore,
  createServerSettings,
  type ServerRollsApi,
} from '../_shared/src/infrastructure/supabase/serverRollStore.ts';
import { createAuthenticator } from '../_shared/src/server/auth.ts';
import { createCombatRoller, silentRollEvents } from '../_shared/src/server/combat/combatRoller.ts';
import { createRollHandler } from '../_shared/src/server/dice/rollHandler.ts';
import { readFunctionEnv } from '../_shared/src/server/env.ts';
import {
  createApplyHandler,
  createNeedsHandler,
  createPreviewHandler,
  createSpendHandler,
  createViewHandler,
} from '../_shared/src/server/rest/restHandler.ts';
import { createRestHttpHandler } from '../_shared/src/server/rest/restHttp.ts';

let env: ReturnType<typeof readFunctionEnv>;
try {
  env = readFunctionEnv((name) => Deno.env.get(name));
} catch {
  console.error('rest: the function is not configured');
  throw new Error('rest: the function is not configured');
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
// The structural check of supabase-js's generic query builder is too deep, as in the web client.
const admin = createClient(env.url, env.serviceRoleKey, noSession) as unknown as ServerBoardApi &
  ServerRestApi &
  ServerRollsApi;

const profiles = createSrdRuleProfiles(createSrdTableProfileSource());
const store = createServerRestStore(admin, profiles, (profileId) =>
  profileId === 'srd-5.2' ? srdRestFacts : null,
);
const roles = createServerRoles(admin);
const sha256: Sha256 = async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));

// The only rule profile there is plays by the SRD; a profile with house rules adds its case here.
const restFor = (profileId: string) => (profileId === 'srd-5.2' ? srdRest : null);
const needsFor = (profileId: string) => (profileId === 'srd-5.2' ? srdNeeds : null);

const roller = createCombatRoller({
  roll: createRollHandler({
    store: createServerRollStore(admin),
    membership: createServerMembership(admin),
    settings: createServerSettings(admin),
    events: silentRollEvents,
    rng: cryptoRng((array) => crypto.getRandomValues(array)),
    sha256,
    newId: () => crypto.randomUUID(),
  }),
  secrets: createServerRollSecrets(admin),
});

Deno.serve(
  createRestHttpHandler({
    allowedOrigin: env.allowedOrigin,
    authenticate: (jwt) =>
      createAuthenticator(
        createClient(env.url, env.anonKey, {
          ...noSession,
          global: { headers: { Authorization: `Bearer ${jwt}` } },
        }).auth,
      )(jwt),
    view: createViewHandler({ roles, store, restFor, needsFor }),
    preview: createPreviewHandler({ roles, store, restFor, needsFor }),
    apply: createApplyHandler({ roles, store, restFor, needsFor, roller, sha256 }),
    spend: createSpendHandler({ roles, store, restFor, needsFor, roller, sha256 }),
    needs: createNeedsHandler({ roles, store, restFor, needsFor }),
  }),
);

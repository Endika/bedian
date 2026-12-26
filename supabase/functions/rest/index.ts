import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { observing } from '../_runtime/observing.ts';
import { castSpell } from '../_shared/src/application/character/castSpell.ts';
import type { RestRoute } from '../_shared/src/application/shared/functionRoutes.ts';
import type { Sha256 } from '../_shared/src/domain/dice/commitment.ts';
import { createSrdTableProfileSource } from '../_shared/src/infrastructure/character/srdProfileSource.ts';
import { createSrdRuleProfiles } from '../_shared/src/infrastructure/character/srdRuleProfiles.ts';
import { cryptoRng } from '../_shared/src/infrastructure/random/cryptoRng.ts';
import {
  composeRestStore,
  needsFor,
  restFor,
} from '../_shared/src/infrastructure/supabase/restSetup.ts';
import {
  createServerAwardStore,
  type ServerAwardApi,
} from '../_shared/src/infrastructure/supabase/serverAwardStore.ts';
import {
  createServerRoles,
  type ServerCampaignAccessApi,
} from '../_shared/src/infrastructure/supabase/serverCampaignAccess.ts';
import {
  createServerCampaignTables,
  type ServerCampaignApi,
} from '../_shared/src/infrastructure/supabase/serverCampaignTable.ts';
import type { ServerRestApi } from '../_shared/src/infrastructure/supabase/serverRestStore.ts';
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
import { createEndpoint } from '../_shared/src/server/endpoint.ts';
import { readFunctionEnv } from '../_shared/src/server/env.ts';
import { createCastHandler } from '../_shared/src/server/rest/castHandler.ts';
import { createApplyHandler } from '../_shared/src/server/rest/restApply.ts';
import { MAX_BODY_BYTES } from '../_shared/src/server/rest/restBody.ts';
import {
  createNeedsHandler,
  createSleepHandler,
  createSpendHandler,
  createViewHandler,
} from '../_shared/src/server/rest/restHandler.ts';
import { createPreviewHandler } from '../_shared/src/server/rest/restPreview.ts';

let env: ReturnType<typeof readFunctionEnv>;
try {
  env = readFunctionEnv((name) => Deno.env.get(name));
} catch {
  console.error('rest: the function is not configured');
  throw new Error('rest: the function is not configured');
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
// The structural check of supabase-js's generic query builder is too deep, as in the web client.
const admin = createClient(
  env.url,
  env.serviceRoleKey,
  noSession,
) as unknown as ServerCampaignAccessApi &
  ServerRestApi &
  ServerRollsApi &
  ServerAwardApi &
  ServerCampaignApi;

const profiles = createSrdRuleProfiles(createSrdTableProfileSource());
const store = composeRestStore(admin, profiles);
const roles = createServerRoles(admin);
const sha256: Sha256 = async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));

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

const { onFault } = observing('rest');

Deno.serve(
  createEndpoint<RestRoute>({
    allowedOrigin: env.allowedOrigin,
    onFault,
    maxBodyBytes: MAX_BODY_BYTES,
    authenticate: (jwt) =>
      createAuthenticator(
        createClient(env.url, env.anonKey, {
          ...noSession,
          global: { headers: { Authorization: `Bearer ${jwt}` } },
        }).auth,
      )(jwt),
    handlers: {
      view: createViewHandler({ roles, store, restFor, needsFor }),
      preview: createPreviewHandler({ roles, store, restFor, needsFor }),
      apply: createApplyHandler({ roles, store, restFor, needsFor, roller, sha256 }),
      spend: createSpendHandler({ roles, store, restFor, needsFor, roller, sha256 }),
      cast: createCastHandler({
        castSpell,
        awards: createServerAwardStore(admin),
        profiles,
        tables: createServerCampaignTables(admin),
      }),
      needs: createNeedsHandler({ roles, store, restFor, needsFor }),
      sleep: createSleepHandler({ roles, store, restFor, needsFor }),
    },
  }),
);

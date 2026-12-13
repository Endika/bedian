import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { GM_TOOLS, validateToolCall } from '../_shared/src/application/ai/gmTools.ts';
import { spokeEvents, validateNarration } from '../_shared/src/application/ai/narration.ts';
import { PRICES } from '../_shared/src/domain/ai/CostLedger.ts';
import { srdMovement } from '../_shared/src/domain/mechanics/srd/srdMovement.ts';
import { srdVision } from '../_shared/src/domain/mechanics/srd/srdVision.ts';
import { createScriptedGameMaster } from '../_shared/src/infrastructure/ai/scriptedGameMaster.ts';
import { cryptoRng } from '../_shared/src/infrastructure/random/cryptoRng.ts';
import {
  createServerAiLedger,
  type ServerAiLedgerApi,
} from '../_shared/src/infrastructure/supabase/serverAiLedger.ts';
import {
  createServerBoardStore,
  createServerRoles,
  type ServerBoardApi,
} from '../_shared/src/infrastructure/supabase/serverBoardStore.ts';
import {
  createServerMembership,
  createServerSettings,
  createServerRollStore,
  type ServerRollsApi,
} from '../_shared/src/infrastructure/supabase/serverRollStore.ts';
import { DEFAULT_LIMITS } from '../_shared/src/server/ai/budget.ts';
import { createGmHttpHandler } from '../_shared/src/server/ai/gmHttp.ts';
import {
  createGmTurnHandler,
  DEFAULT_TURN_LIMITS,
} from '../_shared/src/server/ai/gmTurnHandler.ts';
import { createAuthenticator } from '../_shared/src/server/auth.ts';
import { createMoveHandler } from '../_shared/src/server/board/moveHandler.ts';
import { createRollHandler } from '../_shared/src/server/dice/rollHandler.ts';
import { readFunctionEnv } from '../_shared/src/server/env.ts';

let env: ReturnType<typeof readFunctionEnv>;
try {
  env = readFunctionEnv((name) => Deno.env.get(name));
} catch {
  console.error('gm: the function is not configured');
  throw new Error('gm: the function is not configured');
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
// The structural check of supabase-js's generic query builder is too deep, as in the web client.
const admin = createClient(env.url, env.serviceRoleKey, noSession) as unknown as ServerBoardApi &
  ServerRollsApi &
  ServerAiLedgerApi;
const boards = createServerBoardStore(admin);
const roles = createServerRoles(admin);
const rolls = createServerRollStore(admin);

// The only rule profile there is plays by the SRD; a profile with house movement or sight adds its case here.
const movementFor = (profileId: string) => (profileId === 'srd-5.2' ? srdMovement : null);
const visionFor = (profileId: string) => (profileId === 'srd-5.2' ? srdVision : null);

const free = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

// Until the Bedrock adapter (D4) and the context builder (D5) exist, the scripted game master answers
// with a closing line and costs nothing, over an empty scene.
const turn = createGmTurnHandler({
  gm: createScriptedGameMaster([]),
  tools: GM_TOOLS,
  validateNarration,
  spokeEvents,
  validateToolCall,
  scenes: { load: async () => ({ blocks: [], speakerIds: [] }) },
  boards,
  roles,
  ledger: createServerAiLedger(admin),
  clock: { now: () => new Date() },
  budget: DEFAULT_LIMITS,
  limits: DEFAULT_TURN_LIMITS,
  prices: { ...PRICES, models: { ...PRICES.models, scripted: free } },
  log: (code) => console.error(`gm: ${code}`),
  move: createMoveHandler({ store: boards, roles, movementFor, visionFor }),
  roll: createRollHandler({
    store: rolls,
    membership: createServerMembership(admin),
    settings: createServerSettings(admin),
    rng: cryptoRng((array) => crypto.getRandomValues(array)),
    sha256: async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data)),
    newId: () => crypto.randomUUID(),
  }),
  movementFor,
  newId: () => crypto.randomUUID(),
});

Deno.serve(
  createGmHttpHandler({
    allowedOrigin: env.allowedOrigin,
    authenticate: (jwt) =>
      createAuthenticator(
        createClient(env.url, env.anonKey, {
          ...noSession,
          global: { headers: { Authorization: `Bearer ${jwt}` } },
        }).auth,
      )(jwt),
    turn,
  }),
);

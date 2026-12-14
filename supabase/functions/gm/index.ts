import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { composeGm } from '../_shared/src/composition/composeGm.ts';
import { PRICES } from '../_shared/src/domain/ai/CostLedger.ts';
import { createBedrockGameMaster } from '../_shared/src/infrastructure/ai/bedrockGameMaster.ts';
import { createUnavailableGameMaster } from '../_shared/src/infrastructure/ai/unavailableGameMaster.ts';
import { createSrdProfileSource } from '../_shared/src/infrastructure/character/srdProfileSource.ts';
import { createSrdRuleProfiles } from '../_shared/src/infrastructure/character/srdRuleProfiles.ts';
import {
  createServerAiLedger,
  type ServerAiLedgerApi,
} from '../_shared/src/infrastructure/supabase/serverAiLedger.ts';
import type { ServerBoardApi } from '../_shared/src/infrastructure/supabase/serverBoardStore.ts';
import type { ServerRollsApi } from '../_shared/src/infrastructure/supabase/serverRollStore.ts';
import {
  createServerSceneSource,
  type ServerSceneApi,
} from '../_shared/src/infrastructure/supabase/serverSceneSource.ts';
import { readBedrockEnv } from '../_shared/src/server/ai/bedrockEnv.ts';
import {
  GM_CALL_TIMEOUT_MS,
  GM_MAX_OUTPUT_TOKENS,
} from '../_shared/src/server/ai/gmTurnHandler.ts';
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
  ServerAiLedgerApi &
  ServerSceneApi;

const log = (code: string) => console.error(`gm: ${code}`);

// The game master is Sonnet 4.6 through an application inference profile; without a complete Bedrock
// setting the function still starts, and every turn answers `unavailable`.
const bedrockGameMaster = () => {
  try {
    const bedrock = readBedrockEnv((name) => Deno.env.get(name));
    if (bedrock === null) return createUnavailableGameMaster(log, 'bedrock not configured');
    return createBedrockGameMaster(
      {
        ...bedrock,
        model: 'eu.anthropic.claude-sonnet-4-6',
        maxOutputTokens: GM_MAX_OUTPUT_TOKENS,
        timeoutMs: GM_CALL_TIMEOUT_MS,
      },
      fetch,
      () => new Date(),
    );
  } catch (error) {
    // The message names the variables that are missing or malformed, never their values.
    return createUnavailableGameMaster(log, `bedrock misconfigured: ${(error as Error).message}`);
  }
};

Deno.serve(
  composeGm({
    admin,
    gm: bedrockGameMaster(),
    scenes: createServerSceneSource(admin, createSrdRuleProfiles(createSrdProfileSource())),
    ledger: createServerAiLedger(admin),
    prices: PRICES,
    log,
    authApiFor: (jwt) =>
      createClient(env.url, env.anonKey, {
        ...noSession,
        global: { headers: { Authorization: `Bearer ${jwt}` } },
      }).auth,
    allowedOrigin: env.allowedOrigin,
  }),
);

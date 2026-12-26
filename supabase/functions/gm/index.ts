import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { background, observing } from '../_runtime/observing.ts';
import { composeFoundReader, composeRoomsReader } from '../_shared/src/composition/boardTraps.ts';
import { composeCombatReader } from '../_shared/src/composition/combatReader.ts';
import { composeGm } from '../_shared/src/composition/composeGm.ts';
import { loadAmbientScripts } from '../_shared/src/content/ambient/index.ts';
import { PRICES } from '../_shared/src/domain/ai/CostLedger.ts';
import { createBedrockGameMaster } from '../_shared/src/infrastructure/ai/bedrockGameMaster.ts';
import { createBedrockTextModel } from '../_shared/src/infrastructure/ai/bedrockTextModel.ts';
import { createUnavailableGameMaster } from '../_shared/src/infrastructure/ai/unavailableGameMaster.ts';
import { createUnavailableTextModel } from '../_shared/src/infrastructure/ai/unavailableTextModel.ts';
import { createSrdTableProfileSource } from '../_shared/src/infrastructure/character/srdProfileSource.ts';
import { createSrdRuleProfiles } from '../_shared/src/infrastructure/character/srdRuleProfiles.ts';
import { createSrdCreatureSource } from '../_shared/src/infrastructure/compendium/srdCreatureSource.ts';
import { composeRestStore } from '../_shared/src/infrastructure/supabase/restSetup.ts';
import type { ServerSceneApi } from '../_shared/src/infrastructure/supabase/sceneTables.ts';
import {
  createServerSpendReserver,
  type ServerSpendApi,
} from '../_shared/src/infrastructure/supabase/serverAiLedger.ts';
import type { ServerAwardApi } from '../_shared/src/infrastructure/supabase/serverAwardStore.ts';
import type { ServerBoardCreatorApi } from '../_shared/src/infrastructure/supabase/serverBoardCreator.ts';
import type { ServerBoardApi } from '../_shared/src/infrastructure/supabase/serverBoardStore.ts';
import type { ServerCampaignAccessApi } from '../_shared/src/infrastructure/supabase/serverCampaignAccess.ts';
import type { ServerCampaignBoardsApi } from '../_shared/src/infrastructure/supabase/serverCampaignBoards.ts';
import type { ServerCampaignApi } from '../_shared/src/infrastructure/supabase/serverCampaignTable.ts';
import type { ServerCombatApi } from '../_shared/src/infrastructure/supabase/serverCombatStore.ts';
import type { ServerConcentrationApi } from '../_shared/src/infrastructure/supabase/serverConcentrations.ts';
import type { ServerFightersApi } from '../_shared/src/infrastructure/supabase/serverFighters.ts';
import type { ServerGameLogApi } from '../_shared/src/infrastructure/supabase/serverGameLogStore.ts';
import type { ServerGiftApi } from '../_shared/src/infrastructure/supabase/serverGiftStore.ts';
import type { ServerLastingApi } from '../_shared/src/infrastructure/supabase/serverLastingEffects.ts';
import type { ServerMapApi } from '../_shared/src/infrastructure/supabase/serverMapLibrary.ts';
import type { ServerVitalsApi } from '../_shared/src/infrastructure/supabase/serverPartyVitals.ts';
import type { ServerPlaceApi } from '../_shared/src/infrastructure/supabase/serverPlaceSource.ts';
import type { ServerProposalApi } from '../_shared/src/infrastructure/supabase/serverProposalStore.ts';
import type { ServerRestApi } from '../_shared/src/infrastructure/supabase/serverRestStore.ts';
import type { ServerRollsApi } from '../_shared/src/infrastructure/supabase/serverRollStore.ts';
import type { ServerRoundApi } from '../_shared/src/infrastructure/supabase/serverRoundLog.ts';
import {
  createServerCompanionSceneSource,
  createServerSceneSource,
} from '../_shared/src/infrastructure/supabase/serverSceneSource.ts';
import type { ServerSearchApi } from '../_shared/src/infrastructure/supabase/serverSearchStore.ts';
import type { ServerNotesApi } from '../_shared/src/infrastructure/supabase/serverSessionNotes.ts';
import type { ServerSessionApi } from '../_shared/src/infrastructure/supabase/serverSessionSummaries.ts';
import type { ServerStoryApi } from '../_shared/src/infrastructure/supabase/serverStoryLog.ts';
import type { ServerTrapApi } from '../_shared/src/infrastructure/supabase/serverTrapStates.ts';
import type { ServerTurnApi } from '../_shared/src/infrastructure/supabase/serverTurnStore.ts';
import type { ServerWalkApi } from '../_shared/src/infrastructure/supabase/serverWalkStore.ts';
import { readBedrockEnv } from '../_shared/src/server/ai/bedrockEnv.ts';
import {
  DRAFT_CALL_TIMEOUT_MS,
  DRAFT_MAX_OUTPUT_TOKENS,
} from '../_shared/src/server/ai/dossierHandler.ts';
import {
  GM_CALL_TIMEOUT_MS,
  GM_MAX_OUTPUT_TOKENS,
} from '../_shared/src/server/ai/gmTurnHandler.ts';
import { readFunctionEnv } from '../_shared/src/server/env.ts';
import {
  SUMMARY_CALL_TIMEOUT_MS,
  SUMMARY_MAX_OUTPUT_TOKENS,
} from '../_shared/src/server/session/summaryHandler.ts';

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
  ServerCampaignAccessApi &
  ServerCampaignBoardsApi &
  ServerBoardCreatorApi &
  ServerWalkApi &
  ServerRollsApi &
  ServerSpendApi &
  ServerCampaignApi &
  ServerProposalApi &
  ServerGameLogApi &
  ServerSceneApi &
  ServerTurnApi &
  ServerRoundApi &
  ServerMapApi &
  ServerPlaceApi &
  ServerCombatApi &
  ServerFightersApi &
  ServerConcentrationApi &
  ServerLastingApi &
  ServerVitalsApi &
  ServerSessionApi &
  ServerNotesApi &
  ServerTrapApi &
  ServerSearchApi &
  ServerRestApi &
  ServerStoryApi &
  ServerGiftApi &
  ServerAwardApi;

const { telemetry, log } = observing('gm');

/** An Edge Function may run for 150 s, so a step that has not come back by then is lost. */
const LEASE_SECONDS = 150;

const MODEL = 'eu.anthropic.claude-sonnet-4-6';

// The game master is Sonnet 4.6 through an application inference profile; without a complete Bedrock
// setting the function still starts, and every turn and every dossier answers `unavailable`. The
// same profile writes the dossiers.
const bedrock = <T>(
  build: (settings: NonNullable<ReturnType<typeof readBedrockEnv>>) => T,
  unavailable: (reason: string) => T,
): T => {
  try {
    const settings = readBedrockEnv((name) => Deno.env.get(name));
    return settings === null ? unavailable('bedrock not configured') : build(settings);
  } catch (error) {
    // The message names the variables that are missing or malformed, never their values.
    return unavailable(`bedrock misconfigured: ${(error as Error).message}`);
  }
};

let modelConfigured = true;

const bedrockGameMaster = () =>
  bedrock(
    (settings) =>
      createBedrockGameMaster(
        {
          ...settings,
          model: MODEL,
          maxOutputTokens: GM_MAX_OUTPUT_TOKENS,
          timeoutMs: GM_CALL_TIMEOUT_MS,
        },
        fetch,
        () => new Date(),
      ),
    (reason) => {
      modelConfigured = false;
      return createUnavailableGameMaster(log, reason);
    },
  );

const bedrockTextModel = () =>
  bedrock(
    (settings) =>
      createBedrockTextModel(
        {
          ...settings,
          model: MODEL,
          maxOutputTokens: DRAFT_MAX_OUTPUT_TOKENS,
          timeoutMs: DRAFT_CALL_TIMEOUT_MS,
        },
        fetch,
        () => new Date(),
      ),
    (reason) => createUnavailableTextModel(log, reason),
  );

const bedrockSummaryModel = () =>
  bedrock(
    (settings) =>
      createBedrockTextModel(
        {
          ...settings,
          model: MODEL,
          maxOutputTokens: SUMMARY_MAX_OUTPUT_TOKENS,
          timeoutMs: SUMMARY_CALL_TIMEOUT_MS,
        },
        fetch,
        () => new Date(),
      ),
    (reason) => createUnavailableTextModel(log, reason),
  );

const profiles = createSrdRuleProfiles(createSrdTableProfileSource());
const ambientScripts = await loadAmbientScripts();

const sceneReaders = {
  api: admin,
  profiles,
  combat: composeCombatReader(admin, profiles),
  found: composeFoundReader(admin),
  rests: composeRestStore(admin, profiles),
};
const gameMaster = bedrockGameMaster();

Deno.serve(
  composeGm({
    admin,
    gm: gameMaster,
    text: bedrockTextModel(),
    summaryText: bedrockSummaryModel(),
    creatures: createSrdCreatureSource(),
    profiles,
    ambientScripts,
    scenes: createServerSceneSource({
      ...sceneReaders,
      rooms: composeRoomsReader(admin),
      ambientScripts,
    }),
    companionScenes: createServerCompanionSceneSource(sceneReaders),
    reserver: createServerSpendReserver(admin),
    prices: PRICES,
    log,
    telemetry,
    authApiFor: (jwt) =>
      createClient(env.url, env.anonKey, {
        ...noSession,
        global: { headers: { Authorization: `Bearer ${jwt}` } },
      }).auth,
    allowedOrigin: env.allowedOrigin,
    background,
    leaseSeconds: LEASE_SECONDS,
    modelConfigured,
  }),
);

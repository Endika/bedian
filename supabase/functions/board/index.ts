import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { observing } from '../_runtime/observing.ts';
import { encodeFog } from '../_shared/src/application/board/fogCodec.ts';
import { packMap } from '../_shared/src/application/board/mapCodec.ts';
import type { BoardRoute } from '../_shared/src/application/shared/functionRoutes.ts';
import { composeTraps } from '../_shared/src/composition/boardTraps.ts';
import { composeConcentration } from '../_shared/src/composition/concentration.ts';
import { loadAmbientScripts } from '../_shared/src/content/ambient/index.ts';
import { COVER_PORTRAITS } from '../_shared/src/content/people/coverPortraits.ts';
import type { Sha256 } from '../_shared/src/domain/dice/commitment.ts';
import { srdCombatStats } from '../_shared/src/domain/mechanics/srd/combatStats.ts';
import { srdMaxHitPoints } from '../_shared/src/domain/mechanics/srd/sheetHitPoints.ts';
import { srdCombat } from '../_shared/src/domain/mechanics/srd/srdCombat.ts';
import { srdMovement } from '../_shared/src/domain/mechanics/srd/srdMovement.ts';
import { srdPerception } from '../_shared/src/domain/mechanics/srd/srdPerception.ts';
import { srdVision } from '../_shared/src/domain/mechanics/srd/srdVision.ts';
import { srdTokenTraits } from '../_shared/src/domain/mechanics/srd/tokenTraits.ts';
import { createSrdTableProfileSource } from '../_shared/src/infrastructure/character/srdProfileSource.ts';
import { createSrdRuleProfiles } from '../_shared/src/infrastructure/character/srdRuleProfiles.ts';
import { cryptoRng } from '../_shared/src/infrastructure/random/cryptoRng.ts';
import { createServerBestiary } from '../_shared/src/infrastructure/supabase/serverBestiary.ts';
import type { ServerBoardCreatorApi } from '../_shared/src/infrastructure/supabase/serverBoardCreator.ts';
import { createServerBoardCreator } from '../_shared/src/infrastructure/supabase/serverBoardCreator.ts';
import {
  createServerBoardStore,
  type ServerBoardApi,
} from '../_shared/src/infrastructure/supabase/serverBoardStore.ts';
import type { ServerCampaignAccessApi } from '../_shared/src/infrastructure/supabase/serverCampaignAccess.ts';
import {
  createServerProfiles,
  createServerRoles,
  createServerSeatHolders,
} from '../_shared/src/infrastructure/supabase/serverCampaignAccess.ts';
import type { ServerCampaignBoardsApi } from '../_shared/src/infrastructure/supabase/serverCampaignBoards.ts';
import {
  createServerBoardActivator,
  createServerBoardSources,
  createServerCastPlacement,
  createServerPartyLocator,
} from '../_shared/src/infrastructure/supabase/serverCampaignBoards.ts';
import {
  createServerCampaignTables,
  type ServerCampaignApi,
} from '../_shared/src/infrastructure/supabase/serverCampaignTable.ts';
import {
  createServerCastRoster,
  type ServerCastApi,
} from '../_shared/src/infrastructure/supabase/serverCastRoster.ts';
import {
  createServerCombatStore,
  type ServerCombatApi,
} from '../_shared/src/infrastructure/supabase/serverCombatStore.ts';
import type { ServerConcentrationApi } from '../_shared/src/infrastructure/supabase/serverConcentrations.ts';
import { createServerConditions } from '../_shared/src/infrastructure/supabase/serverConditions.ts';
import {
  createServerFighters,
  type ServerFightersApi,
} from '../_shared/src/infrastructure/supabase/serverFighters.ts';
import {
  createServerMapLibrary,
  type ServerMapApi,
} from '../_shared/src/infrastructure/supabase/serverMapLibrary.ts';
import {
  createServerPartyVitals,
  type ServerVitalsApi,
} from '../_shared/src/infrastructure/supabase/serverPartyVitals.ts';
import {
  createServerMembership,
  createServerRollSecrets,
  createServerRollStore,
  createServerSettings,
  type ServerRollsApi,
} from '../_shared/src/infrastructure/supabase/serverRollStore.ts';
import {
  createServerSearchStore,
  type ServerSearchApi,
} from '../_shared/src/infrastructure/supabase/serverSearchStore.ts';
import { createServerSkillBonuses } from '../_shared/src/infrastructure/supabase/serverSkillBonuses.ts';
import {
  createServerTownsfolk,
  type ServerTownsfolkApi,
} from '../_shared/src/infrastructure/supabase/serverTownsfolk.ts';
import type { ServerTrapApi } from '../_shared/src/infrastructure/supabase/serverTrapStates.ts';
import type { ServerWalkApi } from '../_shared/src/infrastructure/supabase/serverWalkStore.ts';
import { createServerWalkStore } from '../_shared/src/infrastructure/supabase/serverWalkStore.ts';
import { createAuthenticator } from '../_shared/src/server/auth.ts';
import { createActivateHandler } from '../_shared/src/server/board/activateHandler.ts';
import { createAmbientHandler } from '../_shared/src/server/board/ambientHandler.ts';
import { createBoardWalker } from '../_shared/src/server/board/ambientWalk.ts';
import { createBarsHandler } from '../_shared/src/server/board/barsHandler.ts';
import { createBorderHandler } from '../_shared/src/server/board/borderHandler.ts';
import { createCopyHandler } from '../_shared/src/server/board/copyHandler.ts';
import {
  createBoardMaker,
  createCreateHandler,
} from '../_shared/src/server/board/createHandler.ts';
import { createDisguiseHandler } from '../_shared/src/server/board/disguiseHandler.ts';
import { createDoorHandler } from '../_shared/src/server/board/doorHandler.ts';
import { createEdgesHandler } from '../_shared/src/server/board/edgesHandler.ts';
import { createFogHandler } from '../_shared/src/server/board/fogHandler.ts';
import { createGatherHandler } from '../_shared/src/server/board/gatherHandler.ts';
import { createGoToMapHandler } from '../_shared/src/server/board/goToMapHandler.ts';
import { createMoveHandler } from '../_shared/src/server/board/moveHandler.ts';
import { createNoticeDcHandler } from '../_shared/src/server/board/noticeDcHandler.ts';
import { createPatchHandler } from '../_shared/src/server/board/patchHandler.ts';
import { createPlaceHandler } from '../_shared/src/server/board/placeHandler.ts';
import { createPlaceManyHandler } from '../_shared/src/server/board/placeManyHandler.ts';
import { createRemoveCopiesHandler } from '../_shared/src/server/board/removeCopiesHandler.ts';
import { createRemoveHandler } from '../_shared/src/server/board/removeHandler.ts';
import { createRevealHandler } from '../_shared/src/server/board/revealHandler.ts';
import { createRouteHandler } from '../_shared/src/server/board/routeHandler.ts';
import {
  createSearchCore,
  createSearchHandler,
} from '../_shared/src/server/board/searchHandler.ts';
import { createSecretActHandler } from '../_shared/src/server/board/secretActHandler.ts';
import { createSecretsHandler } from '../_shared/src/server/board/secretsHandler.ts';
import { withSheetHitPoints } from '../_shared/src/server/board/sheetHitPoints.ts';
import { createTransferHandler } from '../_shared/src/server/board/transferHandler.ts';
import { createTrapFinisher } from '../_shared/src/server/board/trapFinish.ts';
import { createViewHandler } from '../_shared/src/server/board/viewHandler.ts';
import { createCombatTurns } from '../_shared/src/server/combat/boardTurns.ts';
import { createCombatRoller, silentRollEvents } from '../_shared/src/server/combat/combatRoller.ts';
import { createInCombat } from '../_shared/src/server/combat/inCombat.ts';
import { createWalkReactions } from '../_shared/src/server/combat/opportunity.ts';
import { createRollHandler } from '../_shared/src/server/dice/rollHandler.ts';
import { createEndpoint } from '../_shared/src/server/endpoint.ts';
import { readFunctionEnv } from '../_shared/src/server/env.ts';

let env: ReturnType<typeof readFunctionEnv>;
try {
  env = readFunctionEnv((name) => Deno.env.get(name));
} catch {
  console.error('board: the function is not configured');
  throw new Error('board: the function is not configured');
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
// The structural check of supabase-js's generic query builder is too deep, as in the web client.
const admin = createClient(env.url, env.serviceRoleKey, noSession) as unknown as ServerBoardApi &
  ServerCampaignAccessApi &
  ServerCampaignApi &
  ServerCampaignBoardsApi &
  ServerBoardCreatorApi &
  ServerWalkApi &
  ServerMapApi &
  ServerCastApi &
  ServerVitalsApi &
  ServerCombatApi &
  ServerFightersApi &
  ServerConcentrationApi &
  ServerRollsApi &
  ServerSearchApi &
  ServerTownsfolkApi &
  ServerTrapApi;
const library = createServerMapLibrary(admin);
const scripts = await loadAmbientScripts();
const ambientScripts = new Set(scripts.map(({ id }) => id));
const patrolling = new Set(
  scripts.filter(({ behaviour }) => behaviour.kind === 'patrol').map(({ id }) => id),
);
const profiles = createSrdRuleProfiles(createSrdTableProfileSource());
const vitals = createServerPartyVitals(admin, profiles, (profileId) =>
  profileId === 'srd-5.2' ? srdMaxHitPoints : null,
);
const boards = withSheetHitPoints(createServerBoardStore(admin), vitals);
const bestiary = createServerBestiary(profiles);
const roles = createServerRoles(admin);
const seatHolders = createServerSeatHolders(admin);
const roster = createServerCastRoster(admin, profiles, (profileId) =>
  profileId === 'srd-5.2' ? srdTokenTraits : null,
);

// The only rule profile there is plays by the SRD; a profile with house movement or sight adds its case here.
const movementFor = (profileId: string) => (profileId === 'srd-5.2' ? srdMovement : null);
const visionFor = (profileId: string) => (profileId === 'srd-5.2' ? srdVision : null);
const perceptionFor = (profileId: string) => (profileId === 'srd-5.2' ? srdPerception : null);
const combatFor = (profileId: string) => (profileId === 'srd-5.2' ? srdCombat : null);

const sha256: Sha256 = async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));
const fighters = createServerFighters(admin, profiles, (profileId) =>
  profileId === 'srd-5.2' ? srdCombatStats : null,
);
// What a walk provokes, and what a trap makes of it, is rolled as a fight is: by the owner of the campaign, silently, with keys that come from the move.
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
const { log, onFault } = observing('board');
const { combats, store } = composeConcentration(admin, {
  store: boards,
  combats: createServerCombatStore(admin),
  fighters,
  roller,
  sha256,
  log,
  onLost: () => {},
});
const reactions = createWalkReactions({ combats, fighters, roller, combatFor, sha256 });
const traps = composeTraps(admin, {
  store,
  combats,
  fighters,
  conditions: createServerConditions(profiles),
  roller,
  combatFor,
  sha256,
});
const walks = createServerWalkStore(admin);
const finish = createTrapFinisher(traps);
const notice = { perceptionFor, skills: createServerSkillBonuses(admin, profiles) };

const townsfolk = createServerTownsfolk(admin);
const boardMaking = {
  boards: createServerBoardCreator(admin),
  roles,
  library,
  townsfolk,
  profiles: createServerProfiles(admin),
  visionFor,
  newId: () => crypto.randomUUID(),
};

Deno.serve(
  createEndpoint<BoardRoute>({
    allowedOrigin: env.allowedOrigin,
    onFault,
    maxBodyBytes: 16_384,
    authenticate: (jwt) =>
      createAuthenticator(
        createClient(env.url, env.anonKey, {
          ...noSession,
          global: { headers: { Authorization: `Bearer ${jwt}` } },
        }).auth,
      )(jwt),
    handlers: {
      move: createMoveHandler({
        store,
        roles,
        movementFor,
        visionFor,
        turns: createCombatTurns({ combats, combatFor }),
        notice,
        reactions,
        traps,
      }),
      search: createSearchHandler({
        store,
        roles,
        core: createSearchCore({
          store,
          searches: createServerSearchStore(admin),
          combats,
          roller,
          notice,
          visionFor,
          combatFor,
          sha256,
        }),
      }),
      door: createDoorHandler({ store, roles, visionFor }),
      edges: createEdgesHandler({ store, roles, visionFor }),
      fog: createFogHandler({ store, roles }),
      create: createCreateHandler(boardMaking),
      place: createPlaceHandler({
        store,
        roles,
        roster,
        bestiary,
        visionFor,
        ambientScripts,
        newId: () => crypto.randomUUID(),
      }),
      'place-many': createPlaceManyHandler({
        store,
        roles,
        roster,
        bestiary,
        visionFor,
        ambientScripts,
        newId: () => crypto.randomUUID(),
      }),
      activate: createActivateHandler({
        store,
        roles,
        activator: createServerBoardActivator(admin),
      }),
      'go-to-map': createGoToMapHandler({
        roles,
        sources: createServerBoardSources(admin),
        make: createBoardMaker(boardMaking),
        activator: createServerBoardActivator(admin),
      }),
      transfer: createTransferHandler({
        store,
        roles,
        parties: createServerPartyLocator(admin),
        visionFor,
        newId: () => crypto.randomUUID(),
      }),
      gather: createGatherHandler({
        store,
        roles,
        roster,
        placement: createServerCastPlacement(admin),
        tables: createServerCampaignTables(admin),
        bestiary,
        visionFor,
        newId: () => crypto.randomUUID(),
      }),
      remove: createRemoveHandler({ store, roles, visionFor }),
      patch: createPatchHandler({
        store,
        roles,
        vitals,
        conditions: createServerConditions(profiles),
        visionFor,
      }),
      copy: createCopyHandler({ store, roles, visionFor, newId: () => crypto.randomUUID() }),
      'remove-copies': createRemoveCopiesHandler({ store, roles, visionFor }),
      disguise: createDisguiseHandler({ store, roles, visionFor, portraits: COVER_PORTRAITS }),
      reveal: createRevealHandler({ store, roles, visionFor }),
      bars: createBarsHandler({ store, roles }),
      border: createBorderHandler({ store, roles }),
      'notice-dc': createNoticeDcHandler({
        store,
        roles,
        perceptionFor,
        skills: createServerSkillBonuses(admin, profiles),
      }),
      ambient: createAmbientHandler({
        store,
        roles,
        walk: createBoardWalker({ walks, scripts, townsfolk, movementFor, visionFor }),
        fighting: createInCombat(combats),
      }),
      route: createRouteHandler({ store, roles, walks, patrolling }),
      secrets: createSecretsHandler({ store, roles, seats: seatHolders, traps: traps.states }),
      'secret-act': createSecretActHandler({ store, roles, states: traps.states, finish }),
      'view-as': createViewHandler({
        store,
        roles,
        seats: seatHolders,
        visionFor,
        encode: { map: packMap, fog: encodeFog },
      }),
    },
  }),
);

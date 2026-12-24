// Generated from src/composition/composeGm.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { awardOfCall } from '../application/ai/awardCall.ts';
import { draftCompanion } from '../application/ai/companionDraft.ts';
import { completeDossier } from '../application/ai/dossierCompletion.ts';
import { draftDossier } from '../application/ai/dossierDraft.ts';
import type { GameMasterAI } from '../application/ai/GameMasterAI.ts';
import {
  COMPANION_COMBAT_TOOLS,
  COMPANION_TOOLS,
  GM_COMBAT_TOOLS,
  GM_PROPOSABLE_TOOLS,
  GM_TOOLS_IN_PLAY,
} from '../application/ai/gmTools.ts';
import { homebrewOfCall } from '../application/ai/homebrewCall.ts';
import { draftMap } from '../application/ai/mapDraft.ts';
import { spokeEvents, validateNarration } from '../application/ai/narration.ts';
import { summariseSession } from '../application/ai/sessionSummary.ts';
import { draftTown } from '../application/ai/townDraft.ts';
import { validateToolCall } from '../application/ai/validateToolCall.ts';
import { mapToJson } from '../application/board/generated/mapJson.ts';
import { companionToJson } from '../application/campaign/companion/companionJson.ts';
import { PEOPLE_PORTRAITS } from '../content/people/portraits.ts';
import type { PriceTable } from '../domain/ai/CostLedger.ts';
import type { AmbientScript } from '../domain/ambient/AmbientScript.ts';
import { DRAFT_TOWN_ACTION } from '../domain/ambient/Town.ts';
import { DRAFT_MAP_ACTION } from '../domain/board/plan/mapRequest.ts';
import { COMPANION_ACTION } from '../domain/campaign/companion/companionRequest.ts';
import { DRAFT_ACTION } from '../domain/campaign/dossier/draftRequest.ts';
import { APPROVE_ACTION } from '../domain/campaign/proposal/proposalRequest.ts';
import { SUMMARISE_ACTION } from '../domain/campaign/sessionRequest.ts';
import { ADVANCE_ACTION, OPEN_STORY_ACTION } from '../domain/campaign/turn/turnRequest.ts';
import type { Sha256 } from '../domain/dice/commitment.ts';
import { srdCombatStats } from '../domain/mechanics/srd/combatStats.ts';
import { srdMaxHitPoints } from '../domain/mechanics/srd/sheetHitPoints.ts';
import { srdCombat } from '../domain/mechanics/srd/srdCombat.ts';
import { srdHomebrew } from '../domain/mechanics/srd/srdHomebrew.ts';
import { srdMovement } from '../domain/mechanics/srd/srdMovement.ts';
import { srdPerception } from '../domain/mechanics/srd/srdPerception.ts';
import { srdVision } from '../domain/mechanics/srd/srdVision.ts';
import { isObject } from '../domain/shared/schema.ts';
import { cryptoRng } from '../infrastructure/random/cryptoRng.ts';
import { composeRestStore, needsFor, restFor } from '../infrastructure/supabase/restSetup.ts';
import {
  createServerAwardStore,
  type ServerAwardApi,
} from '../infrastructure/supabase/serverAwardStore.ts';
import { createServerBestiary } from '../infrastructure/supabase/serverBestiary.ts';
import type { ServerBoardCreatorApi } from '../infrastructure/supabase/serverBoardCreator.ts';
import { createServerBoardCreator } from '../infrastructure/supabase/serverBoardCreator.ts';
import {
  createServerBoardStore,
  type ServerBoardApi,
} from '../infrastructure/supabase/serverBoardStore.ts';
import type { ServerCampaignAccessApi } from '../infrastructure/supabase/serverCampaignAccess.ts';
import {
  createServerProfiles,
  createServerRoles,
  createServerSeatHolders,
} from '../infrastructure/supabase/serverCampaignAccess.ts';
import type { ServerCampaignBoardsApi } from '../infrastructure/supabase/serverCampaignBoards.ts';
import {
  createServerBoardActivator,
  createServerBoardSources,
  createServerPartyLocator,
} from '../infrastructure/supabase/serverCampaignBoards.ts';
import {
  createServerCampaignTables,
  type ServerCampaignApi,
} from '../infrastructure/supabase/serverCampaignTable.ts';
import {
  createServerCastSeats,
  createServerCombatStore,
  type ServerCombatApi,
} from '../infrastructure/supabase/serverCombatStore.ts';
import { createServerConditions } from '../infrastructure/supabase/serverConditions.ts';
import {
  createServerFighters,
  type ServerFightersApi,
} from '../infrastructure/supabase/serverFighters.ts';
import {
  createServerGameEventStore,
  type ServerGameLogApi,
} from '../infrastructure/supabase/serverGameLogStore.ts';
import {
  createServerGiftStore,
  type ServerGiftApi,
} from '../infrastructure/supabase/serverGiftStore.ts';
import {
  createServerMapLibrary,
  type ServerMapApi,
} from '../infrastructure/supabase/serverMapLibrary.ts';
import {
  createServerPartyVitals,
  type ServerVitalsApi,
} from '../infrastructure/supabase/serverPartyVitals.ts';
import {
  createServerPlaceSource,
  type ServerPlaceApi,
} from '../infrastructure/supabase/serverPlaceSource.ts';
import {
  createServerProposalStore,
  type ServerProposalApi,
} from '../infrastructure/supabase/serverProposalStore.ts';
import type { ServerRestApi } from '../infrastructure/supabase/serverRestStore.ts';
import {
  createServerMembership,
  createServerRollSecrets,
  createServerRollStore,
  createServerSettings,
  type ServerRollsApi,
} from '../infrastructure/supabase/serverRollStore.ts';
import {
  createServerRoundLog,
  type ServerRoundApi,
} from '../infrastructure/supabase/serverRoundLog.ts';
import {
  createServerSearchStore,
  type ServerSearchApi,
} from '../infrastructure/supabase/serverSearchStore.ts';
import {
  createServerSessionLines,
  createServerSessionSummaries,
  type ServerSessionApi,
} from '../infrastructure/supabase/serverSessionSummaries.ts';
import { createServerSkillBonuses } from '../infrastructure/supabase/serverSkillBonuses.ts';
import {
  createServerStoryLog,
  type ServerStoryApi,
} from '../infrastructure/supabase/serverStoryLog.ts';
import {
  createServerTownsfolk,
  type ServerTownsfolkApi,
} from '../infrastructure/supabase/serverTownsfolk.ts';
import {
  createServerTrapAuthors,
  createServerTrapStates,
  type ServerTrapApi,
} from '../infrastructure/supabase/serverTrapStates.ts';
import {
  createServerTurnStore,
  type ServerTurnApi,
} from '../infrastructure/supabase/serverTurnStore.ts';
import type { ServerWalkApi } from '../infrastructure/supabase/serverWalkStore.ts';
import { createServerWalkStore } from '../infrastructure/supabase/serverWalkStore.ts';
import { createAward } from '../server/ai/award.ts';
import { DEFAULT_LIMITS } from '../server/ai/budget.ts';
import { createCompanionDraftHandler } from '../server/ai/companionDraftHandler.ts';
import type { CompanionProfiles } from '../server/ai/companionDraftPorts.ts';
import type { CompanionSceneSource } from '../server/ai/companionPorts.ts';
import { DEFAULT_COMPANION_LIMITS } from '../server/ai/companionTurnHandler.ts';
import { createDossierHandler } from '../server/ai/dossierHandler.ts';
import type { CreatureSource, TextModelPort } from '../server/ai/dossierPorts.ts';
import { MAX_BODY_BYTES } from '../server/ai/gmHttp.ts';
import type { SceneSource } from '../server/ai/gmPorts.ts';
import { createToolRunner } from '../server/ai/gmToolRunner.ts';
import { createGmTurnHandler, DEFAULT_TURN_LIMITS } from '../server/ai/gmTurnHandler.ts';
import { createHomebrewGift } from '../server/ai/homebrewGift.ts';
import { createMapDraftHandler } from '../server/ai/mapDraftHandler.ts';
import { createPlaceTravel } from '../server/ai/placeTravel.ts';
import type { SpendReserver } from '../server/ai/ports.ts';
import { createProposalHandler } from '../server/ai/proposalHandler.ts';
import { createTownDraftHandler } from '../server/ai/townDraftHandler.ts';
import { type AuthApi, createAuthenticator } from '../server/auth.ts';
import { createFoundReader, type FoundReader } from '../server/board/aiFound.ts';
import { createAmbientWalk } from '../server/board/ambientWalk.ts';
import { createBoardMaker } from '../server/board/createHandler.ts';
import { createGoToMapHandler } from '../server/board/goToMapHandler.ts';
import { createMoveCore } from '../server/board/moveHandler.ts';
import type { NoticeDeps } from '../server/board/noticing.ts';
import { createPatchHandler } from '../server/board/patchHandler.ts';
import { createPlaceManyHandler } from '../server/board/placeManyHandler.ts';
import type { LoadedBoard } from '../server/board/ports.ts';
import { createPlacePreparer } from '../server/board/preparePlace.ts';
import {
  AI_GM_SEARCH,
  companionSearch,
  createSearchCore,
  type SearchSeat,
} from '../server/board/searchHandler.ts';
import { withSheetHitPoints } from '../server/board/sheetHitPoints.ts';
import { createTransferHandler } from '../server/board/transferHandler.ts';
import type { TrapDeps } from '../server/board/trapFinish.ts';
import type { ActSeat } from '../server/combat/actHandler.ts';
import {
  type AiCombatDeps,
  companionSeat,
  createAiCombat,
  GM_SEAT,
} from '../server/combat/aiCombat.ts';
import { createCombatTurns } from '../server/combat/boardTurns.ts';
import { createCombatRoller, silentRollEvents } from '../server/combat/combatRoller.ts';
import { createEffectCore, type EffectDeps } from '../server/combat/effectHandler.ts';
import { createInCombat } from '../server/combat/inCombat.ts';
import { createWalkReactions } from '../server/combat/opportunity.ts';
import { type CombatReader, createCombatReader } from '../server/combat/sceneReader.ts';
import { createTurnFlow } from '../server/combat/turnFlow.ts';
import { createViewHandler } from '../server/combat/viewHandler.ts';
import { createRollHandler } from '../server/dice/rollHandler.ts';
import { createEndpoint } from '../server/endpoint.ts';
import type { EventActor } from '../server/gamelog/ports.ts';
import { createRollEvents } from '../server/gamelog/rollEvents.ts';
import { createApplyHandler } from '../server/rest/restApply.ts';
import { createSummaryHandler } from '../server/session/summaryHandler.ts';
import { measuredCall, measuredLog, measuredReserver } from '../server/telemetry/measured.ts';
import type { AiTask, Telemetry } from '../server/telemetry/Telemetry.ts';
import { createAdvanceHandler } from '../server/turn/advanceHandler.ts';
import { createOpenStoryHandler } from '../server/turn/openStoryHandler.ts';

export type GmCompositionDeps = {
  /** A service-role client: it bypasses row level security, so only a server host may hold it. */
  admin: ServerTownsfolkApi &
    ServerBoardApi &
    ServerCampaignAccessApi &
    ServerCampaignBoardsApi &
    ServerBoardCreatorApi &
    ServerWalkApi &
    ServerRollsApi &
    ServerCampaignApi &
    ServerProposalApi &
    ServerGameLogApi &
    ServerTurnApi &
    ServerRoundApi &
    ServerMapApi &
    ServerPlaceApi &
    ServerCombatApi &
    ServerFightersApi &
    ServerVitalsApi &
    ServerSessionApi &
    ServerTrapApi &
    ServerSearchApi &
    ServerRestApi &
    ServerStoryApi &
    ServerGiftApi &
    ServerAwardApi;
  gm: GameMasterAI;
  /** The same model for the jobs that need no tools: it writes the dossier of a campaign and its companions. */
  text: TextModelPort;
  /** The model of the summaries, with the shorter calls they need; without one they use `text`. */
  summaryText?: TextModelPort;
  /** The creatures a dossier may name, by rule profile. */
  creatures: CreatureSource;
  /** The rules of each profile, which a companion is built with. */
  profiles: CompanionProfiles;
  /** The library of ambient scripts: what each townsperson does when the round walks them. */
  ambientScripts: readonly AmbientScript[];
  /** What the model reads each turn and who may speak. */
  scenes: SceneSource;
  /** What an AI companion reads each turn, with its own personality. */
  companionScenes: CompanionSceneSource;
  /** Books the spend of every model call before it is made, and settles it afterwards. */
  reserver: SpendReserver;
  prices: PriceTable;
  log(code: string): void;
  telemetry: Telemetry;
  /** The Auth API as the person with this JWT sees it. */
  authApiFor(jwt: string): AuthApi;
  allowedOrigin: string;
  /** How long a step of the round belongs to whoever took it, before it counts as lost. */
  leaseSeconds: number;
  /** False when no model is wired (the game master is the unavailable one), so the round is never tried. */
  modelConfigured: boolean;
};

const SRD = {
  movement: srdMovement,
  vision: srdVision,
  combat: srdCombat,
  perception: srdPerception,
  maxHitPoints: srdMaxHitPoints,
  combatStats: srdCombatStats,
  homebrew: srdHomebrew,
};

// The only rule profile there is plays by the SRD; a profile with house movement or sight adds its case here.
const profileOf = (profileId: string) => (profileId === 'srd-5.2' ? SRD : null);

export function maxHitPointsFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.maxHitPoints;
}

export function combatStatsFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.combatStats;
}

export function movementFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.movement;
}

export function visionFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.vision;
}

export function perceptionFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.perception;
}

export function combatFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.combat;
}

export function homebrewFor(profileId: string) {
  const profile = profileOf(profileId);
  return profile === null ? null : profile.homebrew;
}

type CombatReadsApi = ServerBoardApi &
  ServerCampaignAccessApi &
  ServerCombatApi &
  ServerFightersApi &
  ServerVitalsApi;

/** What every reader of a combat shares: its store, the board with the hit points of the sheets, and the fighters. */
function combatReads(admin: CombatReadsApi, profiles: CompanionProfiles) {
  return {
    combats: createServerCombatStore(admin),
    // The combat reads hit points as the table does, from the sheets of the characters.
    combatBoards: withSheetHitPoints(
      createServerBoardStore(admin),
      createServerPartyVitals(admin, profiles, maxHitPointsFor),
    ),
    fighters: createServerFighters(admin, profiles, combatStatsFor),
  };
}

/** What the game master and the companions read of a combat, from the same view of it as the table's own. */
export function composeCombatReader(
  admin: CombatReadsApi,
  profiles: CompanionProfiles,
): CombatReader {
  const { combats, combatBoards, fighters } = combatReads(admin, profiles);
  return createCombatReader({
    view: createViewHandler({
      store: combatBoards,
      roles: createServerRoles(admin),
      seats: createServerSeatHolders(admin),
      combats,
      fighters,
      combatFor,
    }),
    store: combatBoards,
    combats,
    fighters,
    combatFor,
  });
}

/** What an AI is told of what the party found on a board, wired the same way wherever the scenes are read. */
export function composeFoundReader(admin: ServerBoardApi & ServerTrapApi): FoundReader {
  return createFoundReader({
    store: createServerBoardStore(admin),
    traps: createServerTrapStates(admin),
  });
}

/**
 * The game master's turn, wired the same way wherever it is served: the `gm` function and the local
 * bridge differ only in the model, the reserver and who holds the clients.
 */
export function composeGm(deps: GmCompositionDeps): (request: Request) => Promise<Response> {
  const { admin, telemetry } = deps;
  const log = measuredLog(deps.log, telemetry);
  const clock = { now: () => new Date() };
  const spendOn = (task: AiTask) => ({
    reserver: measuredReserver(deps.reserver, telemetry, task),
    clock,
    budget: DEFAULT_LIMITS,
    prices: deps.prices,
    log,
  });
  const writing = (task: AiTask, model: TextModelPort = deps.text) => ({
    ...spendOn(task),
    model: { complete: measuredCall(model.complete.bind(model), telemetry, task) },
  });
  const playing = (task: AiTask) => ({
    ...spendOn(task),
    gm: { takeTurn: measuredCall(deps.gm.takeTurn.bind(deps.gm), telemetry, task) },
  });
  const boards = createServerBoardStore(admin);
  const roles = createServerRoles(admin);
  const newId = () => crypto.randomUUID();
  const townsfolk = createServerTownsfolk(admin);
  const { combats, combatBoards, fighters } = combatReads(admin, deps.profiles);
  const turnPatch = createPatchHandler({ store: boards, roles, visionFor });
  const placeMany = createPlaceManyHandler({
    store: boards,
    roles,
    // It only puts foes and people of the story on a board, which no seat holds.
    // Stryker disable next-line all: equivalent, with no token of a seat the roster is never asked
    roster: { castOf: async () => [] },
    bestiary: createServerBestiary(deps.profiles),
    visionFor,
    ambientScripts: new Set(),
    newId,
  });
  const travel = createPlaceTravel({
    places: createServerPlaceSource(admin),
    boards,
    prepare: createPlacePreparer({
      boards,
      // Stryker disable next-line ArrayDeclaration: equivalent, a board whose rules are unknown takes no tokens at all
      creaturesOf: async (profileId) => (await deps.profiles.load(profileId))?.monsters ?? [],
      placeMany,
    }),
    goToMap: createGoToMapHandler({
      roles,
      sources: createServerBoardSources(admin),
      make: createBoardMaker({
        boards: createServerBoardCreator(admin),
        roles,
        library: createServerMapLibrary(admin),
        townsfolk,
        profiles: createServerProfiles(admin),
        visionFor,
        newId,
      }),
      activator: createServerBoardActivator(admin),
    }),
    transfer: createTransferHandler({
      store: boards,
      roles,
      parties: createServerPartyLocator(admin),
      visionFor,
      newId,
    }),
  });
  const gameEvents = createServerGameEventStore(admin);
  const sha256: Sha256 = async (data) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const rng = cryptoRng((array) => crypto.getRandomValues(array));
  // A step's rolls are written as the one who plays it, not as the owner whose budget pays for it.
  const rollAs = (actor?: EventActor) =>
    createRollHandler({
      store: createServerRollStore(admin),
      membership: createServerMembership(admin),
      settings: createServerSettings(admin),
      events: createRollEvents(gameEvents, actor),
      rng,
      sha256,
      newId,
    });
  const combatRoller = createCombatRoller({
    roll: createRollHandler({
      store: createServerRollStore(admin),
      membership: createServerMembership(admin),
      settings: createServerSettings(admin),
      events: silentRollEvents,
      rng,
      sha256,
      newId,
    }),
    secrets: createServerRollSecrets(admin),
  });
  const combatDeps: AiCombatDeps = {
    store: combatBoards,
    combats,
    fighters,
    seats: createServerCastSeats(admin),
    conditions: createServerConditions(deps.profiles),
    roller: combatRoller,
    flow: createTurnFlow({ store: combatBoards, combats, roller: combatRoller, sha256 }),
    combatFor,
    visionFor,
    rng,
    sha256,
  };
  // The creatures that a walk provokes, and the trap that it goes off in, are worked out against the hit points of the sheets, as the combat reads them.
  const traps = composeTraps(admin, combatDeps);
  const notice: NoticeDeps = {
    perceptionFor,
    skills: createServerSkillBonuses(admin, deps.profiles),
  };
  const searchCore = createSearchCore({
    store: combatBoards,
    searches: createServerSearchStore(admin),
    combats,
    roller: combatRoller,
    notice,
    visionFor,
    combatFor,
    sha256,
  });
  const searchAs =
    (seat: SearchSeat) => (board: LoadedBoard, tokenId: string, requestKey: string) =>
      searchCore(seat, board, { tokenId, requestKey });
  const turnMove = createMoveCore({
    store: combatBoards,
    roles,
    movementFor,
    visionFor,
    turns: createCombatTurns({ combats, combatFor }),
    notice,
    reactions: createWalkReactions({
      combats,
      fighters,
      roller: combatRoller,
      combatFor,
      sha256,
    }),
    traps,
  });
  const combatAs = (seat: ActSeat) => createAiCombat(combatDeps, seat);
  const restStore = composeRestStore(admin, deps.profiles);
  // The game master rests the party through the use case of its own button, so every rule of it holds for the model too.
  const rest = createApplyHandler({
    roles,
    store: restStore,
    restFor,
    needsFor,
    roller: combatRoller,
    sha256,
  });
  const giveHomebrew = createHomebrewGift({
    readCall: homebrewOfCall,
    gifts: createServerGiftStore(admin),
    profiles: deps.profiles,
    homebrewFor,
    clock,
  });
  const award = createAward({
    readCall: awardOfCall,
    awards: createServerAwardStore(admin),
    profiles: deps.profiles,
  });
  const proposals = createServerProposalStore(admin);
  const walkAmbient = createAmbientWalk({
    boards,
    walks: createServerWalkStore(admin),
    scripts: deps.ambientScripts,
    townsfolk,
    movementFor,
    visionFor,
  });
  const approveProposal = createProposalHandler({
    roles,
    proposals,
    walkAmbient,
    fighting: createInCombat(combats),
    log,
    combat: combatAs(GM_SEAT),
    tools: GM_PROPOSABLE_TOOLS,
    validateNarration,
    validateToolCall,
    run: createToolRunner({
      boards,
      move: turnMove,
      search: searchAs(AI_GM_SEARCH),
      patch: turnPatch,
      roll: rollAs(),
      travel,
      rest,
      giveHomebrew,
      award,
      combat: combatAs(GM_SEAT),
      movementFor,
      newId,
      sha256,
    }),
  });
  const gmDeps = (actor?: EventActor) => ({
    ...playing('gm'),
    tools: GM_TOOLS_IN_PLAY,
    combatTools: GM_COMBAT_TOOLS,
    validateNarration,
    spokeEvents,
    validateToolCall,
    scenes: deps.scenes,
    boards,
    roles,
    proposals,
    limits: DEFAULT_TURN_LIMITS,
    move: turnMove,
    search: searchAs(AI_GM_SEARCH),
    patch: turnPatch,
    roll: rollAs(actor),
    travel,
    rest,
    giveHomebrew,
    award,
    combat: combatAs(GM_SEAT),
    movementFor,
    newId,
    sha256,
  });
  const turn = createGmTurnHandler(gmDeps());
  const companionDeps = (actor: { kind: 'companion'; seatId: string }) => ({
    ...playing('companion'),
    tools: COMPANION_TOOLS,
    combatTools: COMPANION_COMBAT_TOOLS,
    validateNarration,
    spokeEvents,
    validateToolCall,
    companions: deps.companionScenes,
    boards,
    roles,
    limits: DEFAULT_COMPANION_LIMITS,
    move: turnMove,
    search: searchAs(companionSearch(actor.seatId)),
    patch: turnPatch,
    roll: rollAs(actor),
    travel,
    rest,
    giveHomebrew,
    award,
    combat: combatAs(companionSeat(actor.seatId)),
    movementFor,
    newId,
    sha256,
  });
  const advance = createAdvanceHandler({
    roles,
    turns: createServerTurnStore(admin),
    roundLog: createServerRoundLog(admin),
    scenes: deps.scenes,
    companions: deps.companionScenes,
    boards,
    combat: combatAs(GM_SEAT),
    walkAmbient,
    gm: gmDeps,
    companion: companionDeps,
    clock,
    leaseSeconds: deps.leaseSeconds,
    modelConfigured: deps.modelConfigured,
    log,
  });
  const openStory = createOpenStoryHandler({
    roles,
    turns: createServerTurnStore(admin),
    story: createServerStoryLog(admin),
    scenes: deps.scenes,
    boards,
    events: gameEvents,
    gm: gmDeps,
    modelConfigured: deps.modelConfigured,
  });
  const dossier = createDossierHandler({
    ...writing('dossier'),
    roles,
    creatures: deps.creatures,
    tables: createServerCampaignTables(admin),
    draft: (model, { dossier, ...input }) =>
      dossier
        ? completeDossier({ model, newId }, { ...input, dossier })
        : draftDossier({ model, newId }, input),
  });
  const companion = createCompanionDraftHandler({
    ...writing('companion_draft'),
    roles,
    tables: createServerCampaignTables(admin),
    profiles: deps.profiles,
    draft: async (model, input) => {
      const drafted = await draftCompanion({ model, newId }, input);
      return drafted.ok ? { ...drafted, companion: companionToJson(drafted.companion) } : drafted;
    },
  });
  const map = createMapDraftHandler({
    ...writing('map'),
    roles,
    tables: createServerCampaignTables(admin),
    draft: async (model, input) => {
      const drafted = await draftMap({ model, newId }, input);
      return drafted.ok ? { ...drafted, map: mapToJson(drafted.map) } : drafted;
    },
  });
  const town = createTownDraftHandler({
    ...writing('town'),
    roles,
    tables: createServerCampaignTables(admin),
    draft: (model, input) => draftTown({ model, newId }, { ...input, portraits: PEOPLE_PORTRAITS }),
  });
  const summary = createSummaryHandler({
    ...writing('summary', deps.summaryText),
    roles,
    store: createServerSessionSummaries(admin),
    lines: createServerSessionLines(admin),
    summarise: (model, input) => summariseSession({ model }, input),
    leaseSeconds: deps.leaseSeconds,
    modelConfigured: deps.modelConfigured,
  });
  return createEndpoint({
    allowedOrigin: deps.allowedOrigin,
    maxBodyBytes: MAX_BODY_BYTES,
    headers: { 'Cache-Control': 'no-store' },
    onFault: log,
    authenticate: (jwt) => createAuthenticator(deps.authApiFor(jwt))(jwt),
    handlers: (userId, body) => {
      const action = isObject(body) ? body.action : undefined;
      if (action === DRAFT_ACTION) return dossier(userId, body);
      if (action === DRAFT_MAP_ACTION) return map(userId, body);
      if (action === DRAFT_TOWN_ACTION) return town(userId, body);
      if (action === COMPANION_ACTION) return companion(userId, body);
      if (action === APPROVE_ACTION) return approveProposal(userId, body);
      if (action === ADVANCE_ACTION) return advance(userId, body);
      if (action === OPEN_STORY_ACTION) return openStory(userId, body);
      if (action === SUMMARISE_ACTION) return summary(userId, body);
      return turn(userId, body);
    },
  });
}

/**
 * What a walk meets of the traps of a board, wired the same way wherever a token walks: the state of the traps in the
 * service-role client, who signs their lines, and the effect that goes off with them, written as a combat writes
 * whatever happens to a creature.
 */
export function composeTraps(api: ServerTrapApi, effects: EffectDeps): TrapDeps {
  const effect = createEffectCore(effects);
  return {
    states: createServerTrapStates(api),
    authorOf: createServerTrapAuthors(api),
    effect: async (campaignId, actor, key, request) => {
      const campaign = await effects.combats.campaignOf(campaignId);
      return campaign
        ? effect(actor, campaign, campaignId, key, request)
        : { ok: false, error: 'unavailable' };
    },
    sha256: effects.sha256,
  };
}

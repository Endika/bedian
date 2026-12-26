import { awardOfCall } from '../application/ai/awardCall';
import { creatureCalled } from '../application/ai/creatureCalled';
import { homebrewOfCall } from '../application/ai/homebrewCall';
import type { Sha256 } from '../domain/dice/commitment';
import { cryptoRng } from '../infrastructure/random/cryptoRng';
import { composeRestStore, needsFor, restFor } from '../infrastructure/supabase/restSetup';
import { createServerAwardStore } from '../infrastructure/supabase/serverAwardStore';
import { createServerBoardStore } from '../infrastructure/supabase/serverBoardStore';
import { createServerRoles } from '../infrastructure/supabase/serverCampaignAccess';
import { createServerCastSeats } from '../infrastructure/supabase/serverCombatStore';
import { createServerConditions } from '../infrastructure/supabase/serverConditions';
import { createServerGameEventStore } from '../infrastructure/supabase/serverGameLogStore';
import { createServerGiftStore } from '../infrastructure/supabase/serverGiftStore';
import { createServerLastingEffects } from '../infrastructure/supabase/serverLastingEffects';
import {
  createServerMembership,
  createServerRollSecrets,
  createServerRollStore,
  createServerSettings,
} from '../infrastructure/supabase/serverRollStore';
import { createServerSearchStore } from '../infrastructure/supabase/serverSearchStore';
import {
  createServerCheckBonuses,
  createServerSkillBonuses,
} from '../infrastructure/supabase/serverSkillBonuses';
import { createAward } from '../server/ai/award';
import { createEndConcentration } from '../server/ai/endConcentration';
import { createHomebrewGift } from '../server/ai/homebrewGift';
import { createKeepEffect } from '../server/ai/lastingEffectTool';
import { createMoveCore } from '../server/board/moveHandler';
import type { NoticeDeps } from '../server/board/noticing';
import { createOpenDoors } from '../server/board/openDoors';
import { createPatchHandler } from '../server/board/patchHandler';
import type { LoadedBoard } from '../server/board/ports';
import { createSearchCore, type SearchSeat } from '../server/board/searchHandler';
import type { ActSeat } from '../server/combat/actHandler';
import { type AiCombatDeps, createAiCombat } from '../server/combat/aiCombat';
import { createCombatTurns } from '../server/combat/boardTurns';
import { createCombatRoller, silentRollEvents } from '../server/combat/combatRoller';
import { createLostSpells } from '../server/combat/concentration';
import { createWalkReactions } from '../server/combat/opportunity';
import type { RollEvents } from '../server/dice/ports';
import { createRollHandler } from '../server/dice/rollHandler';
import type { EventActor } from '../server/gamelog/ports';
import { createRollEvents } from '../server/gamelog/rollEvents';
import { createApplyHandler } from '../server/rest/restApply';
import type { Spend } from './aiSpend';
import { composeTraps } from './boardTraps';
import { composeTravel } from './boardTravel';
import { combatReads } from './combatReader';
import { composeConcentration } from './concentration';
import type { GmCompositionDeps } from './GmCompositionDeps';
import { combatFor, homebrewFor, movementFor, perceptionFor, visionFor } from './ruleProfiles';
import { composeTurnFlow } from './turnFlow';

/** What an AI does on a board, wired once for the game master and for its companions: each plays from its own seat. */
export function composeHands(deps: GmCompositionDeps, { clock, log }: Spend) {
  const { admin } = deps;
  const boards = createServerBoardStore(admin);
  const roles = createServerRoles(admin);
  const newId = () => crypto.randomUUID();
  const reads = combatReads(admin, deps.profiles);
  const { fighters } = reads;
  const turnPatch = createPatchHandler({ store: boards, roles, visionFor });
  const gameEvents = createServerGameEventStore(admin);
  const { travel, placeMany } = composeTravel(deps, { boards, roles, newId, gameEvents });
  const sha256: Sha256 = async (data) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const rng = cryptoRng((array) => crypto.getRandomValues(array));
  const rollWith = (events: RollEvents) =>
    createRollHandler({
      store: createServerRollStore(admin),
      membership: createServerMembership(admin),
      settings: createServerSettings(admin),
      events,
      rng,
      sha256,
      newId,
      byAi: true,
    });
  // A step's rolls are written as the one who plays it, not as the owner whose budget pays for it.
  const rollAs = (actor?: EventActor) => rollWith(createRollEvents(gameEvents, actor));
  const combatRoller = createCombatRoller({
    roll: rollWith(silentRollEvents),
    secrets: createServerRollSecrets(admin),
  });
  const lostSpells = createLostSpells();
  const {
    concentrations,
    combats,
    store: combatBoards,
  } = composeConcentration(admin, {
    ...reads,
    store: reads.combatBoards,
    roller: combatRoller,
    sha256,
    log,
    onLost: lostSpells.add,
  });
  const combatDeps: AiCombatDeps = {
    store: combatBoards,
    combats,
    fighters,
    seats: createServerCastSeats(admin),
    conditions: createServerConditions(deps.profiles),
    roller: combatRoller,
    flow: composeTurnFlow(admin, {
      store: combatBoards,
      combats,
      fighters,
      roller: combatRoller,
      sha256,
    }),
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
  const checks = createServerCheckBonuses(admin, deps.profiles);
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
  const awards = createServerAwardStore(admin);
  const award = createAward({
    readCall: awardOfCall,
    awards,
    concentrations,
    profiles: deps.profiles,
  });
  /** What an AI may do on the board, each time from the seat it plays. */
  const handsOf = (search: SearchSeat, combat: ActSeat, actor?: EventActor) => ({
    boards,
    move: turnMove,
    openDoors: createOpenDoors(combatBoards, visionFor),
    combats,
    search: searchAs(search),
    patch: turnPatch,
    roll: rollAs(actor),
    checks,
    travel,
    placeMany,
    creatureCalled: async (profileId: string, name: string) =>
      creatureCalled((await deps.profiles.load(profileId))?.monsters ?? [], name),
    rest,
    giveHomebrew,
    award,
    lostSpells: lostSpells.take,
    endConcentration: createEndConcentration({ awards, concentrations }),
    keepEffect: createKeepEffect(createServerLastingEffects(admin)),
    combat: combatAs(combat),
    movementFor,
    newId,
    sha256,
  });
  return { handsOf, combatAs, boards, combats, roles, gameEvents };
}

// Generated from src/composition/gmPlay.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  COMPANION_COMBAT_TOOLS,
  COMPANION_TOOLS,
  GM_COMBAT_TOOLS,
  GM_PROPOSABLE_TOOLS,
  GM_TOOLS_IN_PLAY,
} from '../application/ai/gmTools.ts';
import { spokeEvents, validateNarration } from '../application/ai/narration.ts';
import { writeNotes } from '../application/ai/sessionNotes.ts';
import { validateToolCall } from '../application/ai/validateToolCall.ts';
import { createServerProposalStore } from '../infrastructure/supabase/serverProposalStore.ts';
import { createServerRoundLog } from '../infrastructure/supabase/serverRoundLog.ts';
import { createServerSessionNotes } from '../infrastructure/supabase/serverSessionNotes.ts';
import { createServerSessionLines } from '../infrastructure/supabase/serverSessionSummaries.ts';
import { createServerStoryLog } from '../infrastructure/supabase/serverStoryLog.ts';
import { createServerTownsfolk } from '../infrastructure/supabase/serverTownsfolk.ts';
import { createServerTurnStore } from '../infrastructure/supabase/serverTurnStore.ts';
import { createServerWalkStore } from '../infrastructure/supabase/serverWalkStore.ts';
import { DEFAULT_COMPANION_LIMITS } from '../server/ai/companionTurnHandler.ts';
import { createToolRunner } from '../server/ai/gmToolRunner.ts';
import { createGmTurnHandler, DEFAULT_TURN_LIMITS } from '../server/ai/gmTurnHandler.ts';
import { createProposalHandler } from '../server/ai/proposalHandler.ts';
import { createAmbientWalk } from '../server/board/ambientWalk.ts';
import { AI_GM_SEARCH, companionSearch } from '../server/board/searchHandler.ts';
import { companionSeat, GM_SEAT } from '../server/combat/aiCombat.ts';
import { createInCombat } from '../server/combat/inCombat.ts';
import type { EventActor } from '../server/gamelog/ports.ts';
import { createNotesKeeper } from '../server/session/notesKeeper.ts';
import { createAdvanceHandler } from '../server/turn/advanceHandler.ts';
import { createOpenStoryHandler } from '../server/turn/openStoryHandler.ts';
import { composeHands } from './aiHands.ts';
import type { Spend } from './aiSpend.ts';
import type { GmCompositionDeps } from './GmCompositionDeps.ts';
import { movementFor, visionFor } from './ruleProfiles.ts';

/** What the model does at the table: the turns of the game master and of the companions, the round and the proposals. */
export function composePlay(deps: GmCompositionDeps, spend: Spend) {
  const { admin } = deps;
  const { playing, writing, clock, log } = spend;
  const { handsOf, combatAs, boards, combats, roles, gameEvents } = composeHands(deps, spend);
  const proposals = createServerProposalStore(admin);
  const walkAmbient = createAmbientWalk({
    boards,
    walks: createServerWalkStore(admin),
    scripts: deps.ambientScripts,
    townsfolk: createServerTownsfolk(admin),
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
    run: createToolRunner(handsOf(AI_GM_SEARCH, GM_SEAT)),
  });
  const gmDeps = (actor?: EventActor) => ({
    ...playing('gm'),
    tools: GM_TOOLS_IN_PLAY,
    combatTools: GM_COMBAT_TOOLS,
    validateNarration,
    spokeEvents,
    validateToolCall,
    scenes: deps.scenes,
    roles,
    proposals,
    limits: DEFAULT_TURN_LIMITS,
    ...handsOf(AI_GM_SEARCH, GM_SEAT, actor),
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
    roles,
    limits: DEFAULT_COMPANION_LIMITS,
    ...handsOf(companionSearch(actor.seatId), companionSeat(actor.seatId), actor),
  });
  const notes = createNotesKeeper({
    ...writing('summary', deps.summaryText),
    store: createServerSessionNotes(admin),
    lines: createServerSessionLines(admin),
    leaseSeconds: deps.leaseSeconds,
    write: (model, input) => writeNotes({ model }, input),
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
    takeNotes: (ownerId, campaignId) => deps.background(notes(ownerId, campaignId)),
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
    roundLog: createServerRoundLog(admin),
    scenes: deps.scenes,
    boards,
    events: gameEvents,
    gm: gmDeps,
    modelConfigured: deps.modelConfigured,
  });
  return { turn, advance, openStory, approveProposal };
}

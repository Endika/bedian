import {
  COMPANION_COMBAT_TOOLS,
  COMPANION_TOOLS,
  GM_COMBAT_TOOLS,
  GM_PROPOSABLE_TOOLS,
  GM_TOOLS_IN_PLAY,
} from '../application/ai/gmTools';
import { spokeEvents, validateNarration } from '../application/ai/narration';
import { writeNotes } from '../application/ai/sessionNotes';
import { validateToolCall } from '../application/ai/validateToolCall';
import { createServerProposalStore } from '../infrastructure/supabase/serverProposalStore';
import { createServerRoundLog } from '../infrastructure/supabase/serverRoundLog';
import { createServerSessionNotes } from '../infrastructure/supabase/serverSessionNotes';
import { createServerSessionLines } from '../infrastructure/supabase/serverSessionSummaries';
import { createServerStoryLog } from '../infrastructure/supabase/serverStoryLog';
import { createServerTownsfolk } from '../infrastructure/supabase/serverTownsfolk';
import { createServerTurnStore } from '../infrastructure/supabase/serverTurnStore';
import { createServerWalkStore } from '../infrastructure/supabase/serverWalkStore';
import { DEFAULT_COMPANION_LIMITS } from '../server/ai/companionTurnHandler';
import { createToolRunner } from '../server/ai/gmToolRunner';
import { createGmTurnHandler, DEFAULT_TURN_LIMITS } from '../server/ai/gmTurnHandler';
import { createProposalHandler } from '../server/ai/proposalHandler';
import { createAmbientWalk } from '../server/board/ambientWalk';
import { AI_GM_SEARCH, companionSearch } from '../server/board/searchHandler';
import { companionSeat, GM_SEAT } from '../server/combat/aiCombat';
import { createInCombat } from '../server/combat/inCombat';
import type { EventActor } from '../server/gamelog/ports';
import { createNotesKeeper } from '../server/session/notesKeeper';
import { createAdvanceHandler } from '../server/turn/advanceHandler';
import { createOpenStoryHandler } from '../server/turn/openStoryHandler';
import { composeHands } from './aiHands';
import type { Spend } from './aiSpend';
import type { GmCompositionDeps } from './GmCompositionDeps';
import { movementFor, visionFor } from './ruleProfiles';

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

// Generated from src/server/turn/advanceHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CompanionSceneSource } from '../ai/companionPorts.ts';
import { type CompanionTurnPlayDeps, playCompanionTurn } from '../ai/companionTurnHandler.ts';
import type { SceneSource } from '../ai/gmPorts.ts';
import { type GmTurnHandlerDeps, playGmTurn, proposeGmTurn } from '../ai/gmTurnHandler.ts';
import type { Clock } from '../ai/ports.ts';
import { namesOf } from '../ai/proposalNames.ts';
import type { TurnError, TurnReply } from '../ai/turnLoop.ts';
import type { BoardStore, CampaignRoles } from '../board/ports.ts';
import { parseAdvanceBody } from './advanceBody.ts';
import { eventsOf } from './stepEvents.ts';
import type {
  RoundLog,
  StepActor,
  StepEvent,
  StepFailure,
  TurnClaim,
  TurnPosition,
  TurnStore,
} from './turnPorts.ts';

/** What was done: the game master's turn, the proposal of the copilot, a companion's turn, or nothing. */
export type AdvanceRan = 'gm' | 'proposal' | 'companion' | 'none';

/** What the caller does next: ask again at once, wait for a retry or for a person, or leave it. */
export type AdvanceNext = 'run' | 'wait' | 'idle';

export type AdvanceReply =
  | { ok: true; ran: AdvanceRan; next: AdvanceNext }
  | { ok: false; error: 'invalid_request' | 'not_found' };

export type AdvanceError = Extract<AdvanceReply, { ok: false }>['error'];

export type AdvanceDeps<Tool extends { name: string }> = {
  roles: CampaignRoles;
  turns: TurnStore;
  roundLog: RoundLog;
  scenes: SceneSource;
  companions: CompanionSceneSource;
  boards: BoardStore;
  /** The deps of a turn whose rolls are written as the actor. */
  gm(actor: StepActor): GmTurnHandlerDeps<Tool>;
  companion(actor: StepActor): CompanionTurnPlayDeps<Tool>;
  clock: Clock;
  /** How long a step belongs to whoever claimed it before it counts as lost. */
  leaseSeconds: number;
  /** Whether a model is wired: without one every step would fail the same way, so none is tried. */
  modelConfigured: boolean;
  /** Called with a short fixed code, never with text from a person or a model. */
  log(code: string): void;
};

type Outcome =
  | { ok: true; events: StepEvent[]; proposalId: string | null }
  | { ok: false; error: StepFailure };

const FAILURES: Record<TurnError, StepFailure> = {
  out_of_budget: 'out_of_budget',
  unavailable: 'unavailable',
  timeout: 'timeout',
  invalid_reply: 'invalid_reply',
  // Stryker disable next-line StringLiteral: equivalent, the turn loop never answers these two, they are here for the type
  not_found: 'no_board',
  // Stryker disable next-line StringLiteral: equivalent, the turn loop never answers these two, they are here for the type
  invalid_request: 'not_configured',
};

/** What may pass with another try: the model failed, not the table. */
const RETRYABLE: readonly StepFailure[] = ['unavailable', 'timeout', 'invalid_reply'];

/** What the caller does next, from where the round stands once the step is over. */
export function nextOf(position: TurnPosition | null, now: number): AdvanceNext {
  if (position === null || position.phase === 'players') return 'idle';
  if (position.busy || position.retryAt > now) return 'wait';
  return position.phase === 'companions' || position.gmStep === 'ai' ? 'run' : 'wait';
}

const ranOf = (claim: TurnClaim): AdvanceRan => {
  if (claim.step === 'companion') return 'companion';
  return claim.gmMode === 'copiloto' ? 'proposal' : 'gm';
};

/**
 * Runs one step of the round of a table: the next one the database hands out, as the owner of the
 * campaign and with their budget, whoever asks. Any member of the campaign may ask for it; the
 * lease in the database makes it one at a time. The step is finished when it went well and failed
 * when it did not, and either way the answer says what the caller does next.
 */
export function createAdvanceHandler<Tool extends { name: string }>(deps: AdvanceDeps<Tool>) {
  const turnOf = async (reply: TurnReply, actor: StepActor, boardId: string): Promise<Outcome> => {
    if (!reply.ok) return { ok: false, error: FAILURES[reply.error] };
    if (reply.blocks.length === 0 && reply.refused) return { ok: false, error: 'invalid_reply' };
    const board = await deps.boards.load(boardId);
    const names = board ? namesOf(board.tokens, reply.blocks, []) : {};
    return { ok: true, events: eventsOf(reply.blocks, actor, names), proposalId: null };
  };

  async function playStep(campaignId: string, claim: TurnClaim): Promise<Outcome> {
    const boardId = await deps.turns.activeBoard(campaignId);
    if (boardId === null) return { ok: false, error: 'no_board' };
    const turns = await deps.roundLog.recent({
      campaignId,
      upTo: claim.step === 'gm' ? claim.answeringUpto : null,
      withGm: claim.step === 'gm',
    });
    const base = { userId: claim.ownerId, campaignId, boardId };
    const earlier = turns.map(({ text }) => text);

    if (claim.step === 'companion') {
      const companionId = await deps.turns.companionOf(claim.seatId);
      if (companionId === null) return { ok: false, error: 'no_board' };
      const scene = await deps.companions.load({ ...base, companionId, input: null, turns });
      if (scene === null) return { ok: false, error: 'no_board' };
      const actor: StepActor = { kind: 'companion', seatId: claim.seatId };
      const companionDeps = deps.companion(actor);
      const reply = await playCompanionTurn(
        companionDeps,
        { ...base, limits: companionDeps.limits, earlier },
        scene,
      );
      return turnOf(reply, actor, boardId);
    }

    const scene = await deps.scenes.load({ ...base, input: null, turns });
    if (scene === null) return { ok: false, error: 'no_board' };
    const actor: StepActor = { kind: 'ai_gm' };
    const gmDeps = deps.gm(actor);
    const context = { ...base, input: null, limits: gmDeps.limits, earlier };
    if (claim.gmMode === 'copiloto') {
      const proposed = await proposeGmTurn(gmDeps, context, scene);
      return proposed.ok
        ? { ok: true, events: [], proposalId: proposed.proposalId }
        : { ok: false, error: FAILURES[proposed.error] };
    }
    const reply = await playGmTurn(gmDeps, context, scene);
    return turnOf(reply, actor, boardId);
  }

  async function attempt(campaignId: string, claim: TurnClaim): Promise<Outcome> {
    if (!deps.modelConfigured) return { ok: false, error: 'not_configured' };
    try {
      return await playStep(campaignId, claim);
    } catch {
      deps.log('advance_step_threw');
      return { ok: false, error: 'unavailable' };
    }
  }

  return async (userId: string, body: unknown): Promise<AdvanceReply> => {
    const request = parseAdvanceBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const { campaignId } = request;
    if ((await deps.roles.roleOf(campaignId, userId)) === null) {
      return { ok: false, error: 'not_found' };
    }
    const claim = await deps.turns.claim(campaignId, deps.leaseSeconds);
    if (claim === null) {
      const position = await deps.turns.position(campaignId);
      return { ok: true, ran: 'none', next: nextOf(position, deps.clock.now().getTime()) };
    }
    const outcome = await attempt(campaignId, claim);
    const position =
      (outcome.ok
        ? await deps.turns.finish(campaignId, claim.leaseId, outcome.events, outcome.proposalId)
        : await deps.turns.fail(
            campaignId,
            claim.leaseId,
            outcome.error,
            RETRYABLE.includes(outcome.error),
          )) ?? (await deps.turns.position(campaignId));
    return { ok: true, ran: ranOf(claim), next: nextOf(position, deps.clock.now().getTime()) };
  };
}

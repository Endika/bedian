// Generated from src/server/turn/advanceHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { boolean, fields, optional, reader } from '../../domain/shared/schema.ts';
import type { CompanionSceneSource } from '../ai/companionPorts.ts';
import { type CompanionTurnPlayDeps, playCompanionTurn } from '../ai/companionTurnHandler.ts';
import type { SceneSource, TurnLine } from '../ai/gmPorts.ts';
import { type GmTurnHandlerDeps, playGmTurn, proposeGmTurn } from '../ai/gmTurnHandler.ts';
import type { Clock } from '../ai/ports.ts';
import { namesOf } from '../ai/proposalNames.ts';
import type { TurnError, TurnReply } from '../ai/turnLoop.ts';
import type { BoardReader, CampaignRoles } from '../board/ports.ts';
import { uuid } from '../body.ts';
import type { AiCombat } from '../combat/aiCombat.ts';
import { eventsOf } from './stepEvents.ts';
import type {
  ClaimedCombat,
  RoundLog,
  StepActor,
  StepEvent,
  StepFailure,
  TurnClaim,
  TurnPosition,
  TurnStore,
} from './turnPorts.ts';

/** What was done: the game master's turn (a turn passed on with no model counts), the proposal of the copilot, a companion's turn, or nothing. */
export type AdvanceRan = 'gm' | 'proposal' | 'companion' | 'none';

/**
 * What the caller does next: ask again at once, wait for a retry or for a person, leave it, or `ask` the people of the
 * table whether the combat goes on with none of their characters on its feet.
 */
export type AdvanceNext = 'run' | 'wait' | 'idle' | 'ask';

export type AdvanceReply =
  | { ok: true; ran: AdvanceRan; next: AdvanceNext }
  | { ok: false; error: 'invalid_request' | 'not_found' };

export type AdvanceDeps<Tool extends { name: string }> = {
  roles: CampaignRoles;
  turns: TurnStore;
  roundLog: RoundLog;
  scenes: SceneSource;
  companions: CompanionSceneSource;
  boards: BoardReader;
  /** What the game master does to a combat: it passes the turns that the AI has played. */
  combat: AiCombat;
  /** Walks the townsfolk of a board for the answer the step gives; it throws when it cannot. */
  walkAmbient(boardId: string): Promise<void>;
  /** Has the notes of the session brought up to date, on their own: the step does not wait for them. */
  takeNotes(ownerId: string, campaignId: string): void;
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

/** `goOn` is a person who wants to see the combat go on although no character of a player is on its feet. */
const parseAdvanceBody = reader(fields({ campaignId: uuid, goOn: optional(boolean, false) }));

type Outcome =
  { ok: true; events: StepEvent[]; proposalId: string | null } | { ok: false; error: StepFailure };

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

/** Names a step, the same every time it is tried again, so that what it rolls and does is not done twice. */
const stepKeyOf = (campaignId: string, claim: TurnClaim): string =>
  [
    'step',
    campaignId,
    claim.round,
    claim.combat?.kind ?? claim.step,
    ...(claim.step === 'companion' ? [claim.seatId] : []),
  ].join(':');

const turnKeyOf = (combat: ClaimedCombat): string =>
  ['end', combat.combatId, combat.round, combat.position].join(':');

const turnRefOf = ({ combatId, round, position }: ClaimedCombat) => ({ combatId, round, position });

const ranOf = (claim: TurnClaim): AdvanceRan => {
  if (claim.step === 'companion') return 'companion';
  return claim.gmMode === 'copiloto' ? 'proposal' : 'gm';
};

/** What people wrote last, all together: the lines up to the one before that nobody typed. */
function lastWritten(turns: readonly TurnLine[]): string {
  const said: string[] = [];
  for (const { text, written } of [...turns].reverse()) {
    if (written !== undefined) said.unshift(text);
    else if (said.length > 0) break;
  }
  return said.join(' ');
}

/**
 * Runs one step of the round of a table: the next one the database hands out, as the owner of the
 * campaign and with their budget, whoever asks. Any member of the campaign may ask for it; the
 * lease in the database makes it one at a time. The step is finished when it went well and failed
 * when it did not, and either way the answer says what the caller does next.
 */
export function createAdvanceHandler<Tool extends { name: string }>(deps: AdvanceDeps<Tool>) {
  /** The tokens of the board the step was played on and, when it took the table to another, of that one too. */
  async function tokensAround(campaignId: string, boardId: string): Promise<BoardToken[]> {
    const ids = new Set([boardId, await deps.turns.activeBoard(campaignId)]);
    const boards = await Promise.all(
      [...ids].map((id) => (id === null ? null : deps.boards.load(id))),
    );
    return boards.filter((board) => board !== null).flatMap(({ tokens }) => tokens);
  }

  const turnOf = async (
    reply: TurnReply,
    actor: StepActor,
    { campaignId, boardId }: { campaignId: string; boardId: string },
  ): Promise<Outcome> => {
    if (!reply.ok) return { ok: false, error: FAILURES[reply.error] };
    if (reply.blocks.length === 0 && reply.refused) return { ok: false, error: 'invalid_reply' };
    const names = namesOf(await tokensAround(campaignId, boardId), reply.blocks, []);
    return { ok: true, events: eventsOf(reply.blocks, actor, names), proposalId: null };
  };

  /**
   * The townsfolk walk before the game master reads the scene, so that what it narrates is where they stand. The
   * database walks them once for each answer, however many times the step is tried. A table can do without it, so
   * a failure is logged and the step goes on.
   */
  async function walkTownsfolk(boardId: string): Promise<void> {
    try {
      await deps.walkAmbient(boardId);
    } catch {
      deps.log('advance_walk_threw');
    }
  }

  async function playStep(
    campaignId: string,
    claim: TurnClaim,
    endTurn: () => void,
  ): Promise<Outcome> {
    const boardId = await deps.turns.activeBoard(campaignId);
    if (boardId === null) return { ok: false, error: 'no_board' };
    const turns = await deps.roundLog.recent({
      campaignId,
      upTo: claim.step === 'gm' ? claim.answeringUpto : null,
      withGm: claim.step === 'gm',
    });
    const base = { userId: claim.ownerId, campaignId, boardId };
    const earlier = turns.map(({ text }) => text);
    const stepKey = stepKeyOf(campaignId, claim);

    if (claim.step === 'gm' && claim.gmMode === 'ia' && claim.combat === undefined) {
      await walkTownsfolk(boardId);
    }

    if (claim.step === 'companion') {
      const companionId = await deps.turns.companionOf(claim.seatId);
      if (companionId === null) return { ok: false, error: 'no_board' };
      const scene = await deps.companions.load({ ...base, companionId, input: null, turns });
      if (scene === null) return { ok: false, error: 'no_board' };
      const actor: StepActor = { kind: 'companion', seatId: claim.seatId };
      const companionDeps = deps.companion(actor);
      const reply = await playCompanionTurn(
        companionDeps,
        {
          ...base,
          limits: companionDeps.limits,
          earlier,
          combat: claim.combat && turnRefOf(claim.combat),
          stepKey,
        },
        scene,
      );
      return turnOf(reply, actor, base);
    }

    const scene = await deps.scenes.load({ ...base, input: null, turns });
    if (scene === null) return { ok: false, error: 'no_board' };
    const actor: StepActor = { kind: 'ai_gm' };
    const gmDeps = deps.gm(actor);
    const context = {
      ...base,
      input: null,
      limits: gmDeps.limits,
      earlier,
      stepKey,
      combat: claim.combat && { ...turnRefOf(claim.combat), plays: claim.combat.kind === 'foe' },
      endTurn: claim.combat?.kind === 'answer' ? endTurn : undefined,
      wrote: lastWritten(turns),
    };
    if (claim.gmMode === 'copiloto') {
      const proposed = await proposeGmTurn(gmDeps, context, scene);
      return proposed.ok
        ? { ok: true, events: [], proposalId: proposed.proposalId }
        : { ok: false, error: FAILURES[proposed.error] };
    }
    const reply = await playGmTurn(gmDeps, context, scene);
    return turnOf(reply, actor, base);
  }

  async function attempt(
    campaignId: string,
    claim: TurnClaim,
    endTurn: () => void,
  ): Promise<Outcome> {
    if (!deps.modelConfigured) return { ok: false, error: 'not_configured' };
    try {
      return await playStep(campaignId, claim, endTurn);
    } catch {
      deps.log('advance_step_threw');
      return { ok: false, error: 'unavailable' };
    }
  }

  /** Passes the turn that a step played on; whether the combat is no longer on it, which is what the step wanted. */
  async function passTurn(campaignId: string, combat: ClaimedCombat): Promise<boolean> {
    try {
      const reply = await deps.combat.endTurn(campaignId, turnKeyOf(combat), combat);
      return (
        reply.ok &&
        (reply.ended || reply.round !== combat.round || reply.position !== combat.position)
      );
    } catch {
      deps.log('advance_end_turn_threw');
      return false;
    }
  }

  /**
   * A step of the game master may have begun a combat. Its first turn is entered when the step is over, which settles
   * nothing, so it is settled here, once the lease is let go (settling it earlier would pass a turn and lose the
   * narration of the step). Settling is safe to repeat: a turn that can act is left as it is.
   */
  async function settleNewCombat(campaignId: string, claim: TurnClaim): Promise<boolean> {
    if (claim.step !== 'gm') return false;
    try {
      const turn = await deps.combat.turn(campaignId);
      if (turn === null || turn.combatId === claim.combat?.combatId) return false;
      await deps.combat.settle(campaignId, `settle:${turn.combatId}`);
      return true;
    } catch {
      deps.log('advance_settle_threw');
      return false;
    }
  }

  /** Whether the next step is for the people of the table to ask for: not while a step they asked for is under way. */
  async function waitsForPeople(campaignId: string): Promise<boolean> {
    if (!deps.modelConfigured || !(await deps.combat.playsAlone(campaignId))) return false;
    return (await deps.turns.position(campaignId))?.busy !== true;
  }

  /** Whether the step is the turn of an ally that has nothing to play; a turn that cannot be looked at is played. */
  async function isIdle(
    campaignId: string,
    { kind }: ClaimedCombat,
    gmMode: TurnClaim['gmMode'],
  ): Promise<boolean> {
    if (kind !== 'foe' || gmMode !== 'ia') return false;
    try {
      return await deps.combat.nothingToPlay(campaignId);
    } catch {
      deps.log('advance_idle_threw');
      return false;
    }
  }

  const answer = async (ran: AdvanceRan, position: TurnPosition | null, campaignId: string) => {
    const where = position ?? (await deps.turns.position(campaignId));
    return { ok: true, ran, next: nextOf(where, deps.clock.now().getTime()) } as const;
  };

  /**
   * The turn is over, or has nothing to play, and only has to be passed on, with no model. Whatever goes wrong, the lease is let go before the
   * turn is passed, so another request finds the same `close`; and a pass that did not move the turn answers `wait`,
   * so that nobody asks again at once.
   */
  async function close(campaignId: string, claim: TurnClaim, combat: ClaimedCombat) {
    const finished = await deps.turns.finish(campaignId, claim.leaseId, [], null);
    if (finished === null) return answer('none', null, campaignId);
    if (!(await passTurn(campaignId, combat)))
      return { ok: true, ran: 'none', next: 'wait' } as const;
    return answer('gm', null, campaignId);
  }

  return async (userId: string, body: unknown): Promise<AdvanceReply> => {
    const request = parseAdvanceBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const { campaignId } = request;
    if ((await deps.roles.roleOf(campaignId, userId)) === null) {
      return { ok: false, error: 'not_found' };
    }
    if (!request.goOn && (await waitsForPeople(campaignId))) {
      return { ok: true, ran: 'none', next: 'ask' };
    }
    const claim = await deps.turns.claim(campaignId, deps.leaseSeconds);
    if (claim === null) return answer('none', null, campaignId);
    const { combat } = claim;
    if (combat && (combat.kind === 'close' || (await isIdle(campaignId, combat, claim.gmMode)))) {
      return close(campaignId, claim, combat);
    }
    let ended = false;
    const outcome = await attempt(campaignId, claim, () => {
      ended = true;
    });
    const finished = outcome.ok
      ? await deps.turns.finish(campaignId, claim.leaseId, outcome.events, outcome.proposalId)
      : await deps.turns.fail(
          campaignId,
          claim.leaseId,
          outcome.error,
          RETRYABLE.includes(outcome.error),
        );
    const playedTheTurn =
      finished !== null &&
      outcome.ok &&
      outcome.proposalId === null &&
      (combat?.kind === 'foe' || combat?.kind === 'companion' || ended);
    if (combat && playedTheTurn) await passTurn(campaignId, combat);
    const settled = await settleNewCombat(campaignId, claim);
    if (claim.step === 'gm' && outcome.ok) deps.takeNotes(claim.ownerId, campaignId);
    return answer(ranOf(claim), playedTheTurn || settled ? null : finished, campaignId);
  };
}

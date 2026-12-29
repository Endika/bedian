// Generated from src/server/turn/advanceHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { boolean, fields, optional, reader } from '../../domain/shared/schema.ts';
import type { CompanionSceneSource } from '../ai/companionPorts.ts';
import { type CompanionTurnPlayDeps, playCompanionTurn } from '../ai/companionTurnHandler.ts';
import type { SceneSource, TurnLine } from '../ai/gmPorts.ts';
import type { GmProgress } from '../ai/gmProgress.ts';
import { type GmTurnHandlerDeps, playGmTurn, proposeGmTurn } from '../ai/gmTurnHandler.ts';
import type { Clock } from '../ai/ports.ts';
import { namesOf } from '../ai/proposalNames.ts';
import type { TurnError, TurnReply, TurnStop } from '../ai/turnLoop.ts';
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

/** A turn passed on with no model counts as 'gm'. */
export type AdvanceRan = 'gm' | 'proposal' | 'companion' | 'none';

/** `ask`: ask the table whether the combat goes on with none of their characters on their feet. */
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
  combat: AiCombat;
  /** Throws when it cannot. */
  walkAmbient(boardId: string): Promise<void>;
  /** The step does not wait for them. */
  takeNotes(ownerId: string, campaignId: string): void;
  /** Rolls are written as `actor`. */
  gm(actor: StepActor): GmTurnHandlerDeps<Tool>;
  companion(actor: StepActor): CompanionTurnPlayDeps<Tool>;
  clock: Clock;
  /** After this the step counts as lost. */
  leaseSeconds: number;
  /** Without one every step would fail, so none is tried. */
  modelConfigured: boolean;
  /** Short fixed code, never text from a person or a model. */
  log(code: string): void;
};

/** `goOn`: see the combat go on although no player character is on its feet. */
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

/** A turn that stopped here with nothing told left the players with no answer. */
const CUT_SHORT: Partial<Record<TurnStop, StepFailure>> = {
  max_steps: 'timeout',
  time_budget: 'timeout',
  timeout: 'timeout',
  unavailable: 'unavailable',
  invalid_reply: 'invalid_reply',
  out_of_budget: 'out_of_budget',
};

/** The model failed, not the table, so another try may work. */
const RETRYABLE: readonly StepFailure[] = ['unavailable', 'timeout', 'invalid_reply'];

export function nextOf(position: TurnPosition | null, now: number): AdvanceNext {
  if (position === null || position.phase === 'players') return 'idle';
  if (position.busy || position.retryAt > now) return 'wait';
  return position.phase === 'companions' || position.gmStep === 'ai' ? 'run' : 'wait';
}

/** Same on every retry, so nothing is rolled or done twice. */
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

/** Back to the last line nobody typed. */
function lastWritten(turns: readonly TurnLine[]): string {
  const said: string[] = [];
  for (const { text, written } of [...turns].reverse()) {
    if (written !== undefined) said.unshift(text);
    else if (said.length > 0) break;
  }
  return said.join(' ');
}

/** A lease in the database runs one step at a time. */
export function createAdvanceHandler<Tool extends { name: string }>(deps: AdvanceDeps<Tool>) {
  /** Includes the board it took the table to. */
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
    mustAnswer = false,
  ): Promise<Outcome> => {
    if (!reply.ok) return { ok: false, error: FAILURES[reply.error] };
    if (reply.blocks.length === 0 && reply.refused) return { ok: false, error: 'invalid_reply' };
    if (reply.blocks.length === 0 && mustAnswer) {
      const cut = CUT_SHORT[reply.stop];
      if (cut) return { ok: false, error: cut };
    }
    const names = namesOf(await tokensAround(campaignId, boardId), reply.blocks, []);
    return { ok: true, events: eventsOf(reply.blocks, actor, names), proposalId: null };
  };

  /** Walked before the GM reads the scene; a failure only logs. */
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

    const reload = (at: string) => deps.scenes.load({ ...base, boardId: at, input: null, turns });
    const scene = await reload(boardId);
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
      reload,
      onStep: async (progress: GmProgress) => {
        try {
          await deps.turns.progress(campaignId, claim.leaseId, progress);
        } catch {
          deps.log('advance_progress_threw');
        }
      },
    };
    if (claim.gmMode === 'copiloto') {
      const proposed = await proposeGmTurn(gmDeps, context, scene);
      return proposed.ok
        ? { ok: true, events: [], proposalId: proposed.proposalId }
        : { ok: false, error: FAILURES[proposed.error] };
    }
    const reply = await playGmTurn(gmDeps, context, scene);
    return turnOf(reply, actor, base, claim.combat?.kind !== 'foe');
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

  /** True when the combat is no longer on that turn. */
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

  /** Settled after the lease is let go, or passing the turn would lose the narration. */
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

  /** Not while a step they asked for is under way. */
  async function waitsForPeople(campaignId: string): Promise<boolean> {
    if (!deps.modelConfigured || !(await deps.combat.playsAlone(campaignId))) return false;
    return (await deps.turns.position(campaignId))?.busy !== true;
  }

  /** A turn that cannot be looked at is played. */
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

  /** The lease is let go before the pass, so another request finds the same `close`. */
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

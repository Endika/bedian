// Generated from src/server/combat/actHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isShownToPlayers } from '../../domain/board/BoardToken.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import type { Sprung } from '../board/moveTraps.ts';
import type { CampaignRoles } from '../board/ports.ts';
import type { Landed } from '../board/setOff.ts';
import { cellsSeenNow } from '../board/sight.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { type Act, type ActBody, parseActBody } from './actBody.ts';
import type { ActRefusal, PlanReply } from './actContext.ts';
import { planAction } from './actionPlan.ts';
import { type AttackResult, planAttack } from './attackPlan.ts';
import { type CastContext, type CastResult, planCast } from './castPlan.ts';
import type { CombatRoller } from './combatRoller.ts';
import type { FallResult } from './featureUse.ts';
import type { Casters, CombatCampaign, CombatStore, Fighters } from './ports.ts';
import { planSave, type SaveResult } from './savePlan.ts';
import { isUp } from './standing.ts';
import type { TurnFlow } from './turnFlow.ts';
import { currentSlot, type Member, slotsOf } from './turnOrder.ts';
import { idsFromKey } from './uuidFromKey.ts';

export type ActReply =
  | {
      ok: true;
      round: number;
      position: number;
      /** Set when the same request was made before and is not redone. */
      replayed?: true;
      attack?: AttackResult;
      saves?: SaveResult[];
      /** Named, but behind a wall. */
      sheltered?: string[];
      /** Of a grapple or a shove. */
      works?: boolean;
      /** False when a wall or somebody stops who is pushed. */
      moved?: boolean;
      /** The one a push sends somebody into. */
      trap?: Sprung;
      fall?: FallResult;
      cast?: CastResult;
    }
  | ActRefusal;

export type ActCoreDeps = {
  combats: CombatStore;
  fighters: Fighters;
  casters: Casters;
  flow: TurnFlow;
  roller: CombatRoller;
  combatFor: ByProfile<CombatPolicy>;
  visionFor: ByProfile<VisionPolicy>;
  sha256: Sha256;
  landed: Landed;
};

export type ActHandlerDeps = ActCoreDeps & { roles: CampaignRoles };

/** A seat that is not the game master's reaches only the creatures it `controls`. */
export type ActSeat =
  | { role: 'gm'; actor: EventActor }
  | { role: 'player'; actor: EventActor; controls(member: Member): boolean };

type Planned = {
  attack?: AttackResult;
  saves?: SaveResult[];
  sheltered?: string[];
  works?: boolean;
  moved?: boolean;
  fall?: FallResult;
  cast?: CastResult;
};

async function planOf(context: CastContext, act: Act): Promise<PlanReply<Planned>> {
  if (act.kind === 'cast') return planCast(context, act);
  if (act.kind === 'save') return planSave(context, act);
  if (act.kind === 'action') return planAction(context, act);
  const planned = await planAttack(context, act);
  return planned.ok
    ? { ok: true, plan: { ...planned.plan, result: { attack: planned.plan.result } } }
    : planned;
}

/** When the board moves during the act. */
const ATTEMPTS = 2;

/** Dice are keyed by the request, so a retry or a moved board rolls the same. */
export function createActCore(deps: ActCoreDeps) {
  const { combats, fighters, casters, flow, roller, combatFor, visionFor, sha256, landed } = deps;

  return async (seat: ActSeat, campaign: CombatCampaign, request: ActBody): Promise<ActReply> => {
    const policy = combatFor(campaign.profileId);
    const vision = visionFor(campaign.profileId);
    if (!policy || !vision) return { ok: false, error: 'unavailable' };
    const { role, actor } = seat;

    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const state = await flow.stateOf(request.campaignId);
      if (!state) return { ok: false, error: 'no_combat' };
      const { combat, board } = state;
      const where = { round: combat.round, position: combat.position };
      const ids = idsFromKey(sha256, request.requestKey);
      const key = await ids();
      if (await combats.done(request.campaignId, key))
        return { ok: true, ...where, replayed: true };

      const isIts = ({ token }: Member) => token.id === request.tokenId;
      const now = currentSlot(combat, board).members.find(isIts);
      const member =
        now ??
        (request.act.kind === 'cast'
          ? slotsOf(combat, board)
              .flatMap(({ members }) => members)
              .find(isIts)
          : undefined);
      if (role === 'gm' && !board.tokens.some(({ id }) => id === request.tokenId)) {
        return { ok: false, error: 'token_not_found' };
      }
      if (!member || (seat.role === 'player' && !seat.controls(member))) {
        return { ok: false, error: 'not_your_turn' };
      }
      if (!isUp(member.token)) return { ok: false, error: 'cannot_act' };

      const context: CastContext = {
        role,
        actor,
        state,
        member,
        seenNow: () => cellsSeenNow(board.map, board.tokens, vision),
        policy,
        fighters,
        casters,
        inTurn: now !== undefined,
        nextId: ids,
        roll: async ({ spec, purpose, visibility }) =>
          roller({
            campaignId: request.campaignId,
            rollerId: campaign.ownerId,
            requestKey: await ids(),
            spec,
            purpose,
            visibility,
          }),
      };
      const planned = await planOf(context, request.act);
      if (!planned.ok) return planned;
      const { plan } = planned;
      const applied = await combats.apply({
        combatId: combat.id,
        round: combat.round,
        position: combat.position,
        requestKey: key,
        boardId: board.id,
        boardVersion: board.version,
        tokens: plan.tokens,
        sheets: plan.sheets,
        spent: plan.spent,
        events: plan.events,
      });
      if (applied.applied) {
        const pushed = plan.tokens.find(({ to }) => to);
        const trap = pushed?.to && (await landed(board, pushed.id, pushed.to));
        return { ok: true, ...where, ...plan.result, ...(trap && { trap }) };
      }
      if (applied.reason === 'replayed') return { ok: true, ...where, replayed: true };
      if (applied.reason === 'turn_moved') return { ok: false, error: 'turn_moved' };
    }
    return { ok: false, error: 'conflict' };
  };
}

/** Drops the trap, whose numbers players do not read. */
export function createActHandler(deps: ActHandlerDeps) {
  const { roles, combats } = deps;
  const act = createActCore(deps);

  return async (userId: string, body: unknown): Promise<ActReply> => {
    const request = parseActBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await roles.roleOf(request.campaignId, userId);
    const campaign = role && (await combats.campaignOf(request.campaignId));
    if (!role || !campaign) return { ok: false, error: 'campaign_not_found' };
    const reply = await act(
      {
        role,
        actor: { kind: 'person', userId },
        controls: ({ token }) => token.ownerId === userId && isShownToPlayers(token),
      },
      campaign,
      request,
    );
    // Stryker disable next-line ConditionalExpression: equivalent, a refusal has no trap to take out
    if (!reply.ok) return reply;
    const { trap: _, ...shown } = reply;
    return shown;
  };
}

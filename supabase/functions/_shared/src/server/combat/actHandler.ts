// Generated from src/server/combat/actHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isShownToPlayers } from '../../domain/board/BoardToken.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { CampaignRoles } from '../board/ports.ts';
import { cellsSeenNow } from '../board/sight.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { type Act, type ActBody, parseActBody } from './actBody.ts';
import type { ActError, PlanReply } from './actContext.ts';
import { planAction } from './actionPlan.ts';
import { type AttackResult, planAttack } from './attackPlan.ts';
import type { CombatRoller } from './combatRoller.ts';
import type { CombatCampaign, CombatStore, Fighters } from './ports.ts';
import { planSave, type SaveContext, type SaveResult } from './savePlan.ts';
import { isUp } from './standing.ts';
import type { TurnFlow } from './turnFlow.ts';
import { currentSlot, type Member } from './turnOrder.ts';
import { idsFromKey } from './uuidFromKey.ts';

export type ActReply =
  | {
      ok: true;
      round: number;
      position: number;
      /** Set when the same request had been made before, which is not made again. */
      replayed?: true;
      attack?: AttackResult;
      saves?: SaveResult[];
    }
  | { ok: false; error: ActError };

export type ActCoreDeps = {
  combats: CombatStore;
  fighters: Fighters;
  flow: TurnFlow;
  roller: CombatRoller;
  /** How a rule profile plays a fight, or null for a profile this server does not know. */
  combatFor(profileId: string): CombatPolicy | null;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
  sha256: Sha256;
};

export type ActHandlerDeps = ActCoreDeps & { roles: CampaignRoles };

/** Who acts and how it is written down: the lines name `actor`, and a seat that is not the game master's reaches only the creatures it `controls`. */
export type ActSeat =
  | { role: 'gm'; actor: EventActor }
  | { role: 'player'; actor: EventActor; controls(member: Member): boolean };

type Planned = { attack?: AttackResult; saves?: SaveResult[] };

async function planOf(context: SaveContext, act: Act): Promise<PlanReply<Planned>> {
  if (act.kind === 'save') return planSave(context, act);
  if (act.kind === 'action') return planAction(context, act);
  const planned = await planAttack(context, act);
  return planned.ok
    ? { ok: true, plan: { ...planned.plan, result: { attack: planned.plan.result } } }
    : planned;
}

/** The most times an act is worked out again because the board moved while it was. */
const ATTEMPTS = 2;

/**
 * What a creature does in its turn, for the seat that plays it (a person who owns it, the game master, the AI or a
 * companion): the creature must be of the slot whose turn it is, so a seat that is not the game master's and
 * names a creature it does not control, or that is not in turn, is told `not_your_turn` and nothing else. The whole
 * act is worked out against the combat as it is, rolled as the owner of the campaign with keys that come from the
 * request, and written once with what it spends of the turn: asking again with the same key writes nothing and says
 * so, and if the board moved while it was worked out it is worked out again from the start, with the same keys and
 * so the same dice.
 */
export function createActCore(deps: ActCoreDeps) {
  const { combats, fighters, flow, roller, combatFor, visionFor, sha256 } = deps;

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

      const member = currentSlot(combat, board).members.find(
        ({ token }) => token.id === request.tokenId,
      );
      if (role === 'gm' && !board.tokens.some(({ id }) => id === request.tokenId)) {
        return { ok: false, error: 'token_not_found' };
      }
      if (!member || (seat.role === 'player' && !seat.controls(member))) {
        return { ok: false, error: 'not_your_turn' };
      }
      if (!isUp(member.token)) return { ok: false, error: 'cannot_act' };

      const context: SaveContext = {
        role,
        actor,
        state,
        member,
        seenNow: () => cellsSeenNow(board.map, board.tokens, vision),
        policy,
        fighters,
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
      if (applied.applied) return { ok: true, ...where, ...plan.result };
      if (applied.reason === 'replayed') return { ok: true, ...where, replayed: true };
      if (applied.reason === 'turn_moved') return { ok: false, error: 'turn_moved' };
    }
    return { ok: false, error: 'conflict' };
  };
}

/** What a creature does in its turn, for the person who owns it or the game master; see `createActCore`. */
export function createActHandler(deps: ActHandlerDeps) {
  const { roles, combats } = deps;
  const act = createActCore(deps);

  return async (userId: string, body: unknown): Promise<ActReply> => {
    const request = parseActBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await roles.roleOf(request.campaignId, userId);
    const campaign = role && (await combats.campaignOf(request.campaignId));
    if (!role || !campaign) return { ok: false, error: 'campaign_not_found' };
    return act(
      {
        role,
        actor: { kind: 'person', userId },
        controls: ({ token }) => token.ownerId === userId && isShownToPlayers(token),
      },
      campaign,
      request,
    );
  };
}

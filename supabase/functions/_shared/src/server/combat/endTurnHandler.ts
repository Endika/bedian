// Generated from src/server/combat/endTurnHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { CampaignRoles } from '../board/ports.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { parseEndTurnBody } from './combatBody.ts';
import type { CombatStore } from './ports.ts';
import { type FlowReply, type TurnFlow, turnOf } from './turnFlow.ts';
import { currentSlot } from './turnOrder.ts';
import { idsFromKey } from './uuidFromKey.ts';

export type EndTurnError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'no_combat'
  | 'not_your_turn'
  | 'rate_limited'
  | 'conflict'
  | 'unavailable';

export type EndTurnReply = Extract<FlowReply, { ok: true }> | { ok: false; error: EndTurnError };

export type EndTurnHandlerDeps = {
  roles: CampaignRoles;
  combats: CombatStore;
  flow: TurnFlow;
  /** How a rule profile plays a fight, or null for a profile this server does not know. */
  combatFor(profileId: string): CombatPolicy | null;
  sha256: Sha256;
};

/**
 * Ends the turn of a combat, for whoever owns a creature of the slot whose turn it is, or the game master. It
 * says which turn the caller saw: if the turn has moved since, because the same request came twice or someone
 * else got there first, nothing is passed and the answer is the turn the combat is on, so two requests in a row
 * pass one turn. The turn goes to the next slot that can act (see `createTurnFlow`) and the combat ends when no
 * foe is left standing. A character that was left dying at the start of its turn rolls first, and if it comes
 * round on a natural 20 it keeps its turn.
 */
export function createEndTurnHandler({
  roles,
  combats,
  flow,
  combatFor,
  sha256,
}: EndTurnHandlerDeps) {
  return async (userId: string, body: unknown): Promise<EndTurnReply> => {
    const request = parseEndTurnBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await roles.roleOf(request.campaignId, userId);
    const campaign = role && (await combats.campaignOf(request.campaignId));
    if (!role || !campaign) return { ok: false, error: 'campaign_not_found' };
    const policy = combatFor(campaign.profileId);
    if (!policy) return { ok: false, error: 'unavailable' };
    const state = await flow.stateOf(request.campaignId);
    if (!state) return { ok: false, error: 'no_combat' };

    const { combat, board } = state;
    if (request.round !== combat.round || request.position !== combat.position) {
      return turnOf(state);
    }
    const slot = currentSlot(combat, board);
    if (role !== 'gm' && !slot.tokens.some(({ ownerId }) => ownerId === userId)) {
      return { ok: false, error: 'not_your_turn' };
    }
    const actor: EventActor = { kind: 'person', userId };
    return flow.run(
      { actor, campaign, policy, nextId: idsFromKey(sha256, request.requestKey) },
      state,
      true,
    );
  };
}

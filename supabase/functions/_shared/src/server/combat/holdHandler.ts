// Generated from src/server/combat/holdHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isShownToPlayers } from '../../domain/board/BoardToken.ts';
import type { BoardStore, CampaignRoles } from '../board/ports.ts';
import { parseHoldBody } from './combatBody.ts';
import type { CombatStore } from './ports.ts';

export type HoldError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'no_combat'
  | 'token_not_found'
  | 'unavailable';

export type HoldReply = { ok: true } | { ok: false; error: HoldError };

export type HoldHandlerDeps = { store: BoardStore; roles: CampaignRoles; combats: CombatStore };

/**
 * Keeps the reaction of a creature of the order for something else, or stops keeping it, so that it makes no
 * opportunity attack meanwhile. The owner of the creature may do it, the game master for any, and at any time: it is no
 * part of a turn. A player is told only `token_not_found` of a creature that is not theirs or not in the order.
 */
export function createHoldHandler({ store, roles, combats }: HoldHandlerDeps) {
  return async (userId: string, body: unknown): Promise<HoldReply> => {
    const request = parseHoldBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await roles.roleOf(request.campaignId, userId);
    if (!role) return { ok: false, error: 'campaign_not_found' };
    const combat = await combats.current(request.campaignId);
    if (!combat) return { ok: false, error: 'no_combat' };
    const board = await store.load(combat.boardId);
    const token = board?.tokens.find(({ id }) => id === request.tokenId);
    const inOrder = combat.combatants.some(({ tokenId }) => tokenId === request.tokenId);
    const yours = role === 'gm' || (token?.ownerId === userId && isShownToPlayers(token));
    if (!token || !inOrder || !yours) return { ok: false, error: 'token_not_found' };
    const held = await combats.holdReaction(combat.id, token.id, request.hold);
    return held ? { ok: true } : { ok: false, error: 'no_combat' };
  };
}

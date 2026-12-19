// Generated from src/server/combat/endHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CampaignRoles } from '../board/ports.ts';
import { parseEndBody } from './combatBody.ts';
import { markerLines } from './combatLog.ts';
import type { CombatStore } from './ports.ts';

export type EndError = 'invalid_request' | 'campaign_not_found' | 'forbidden' | 'unavailable';

/** `ended` is whether there was a combat to end: ending none is not an error. */
export type EndReply = { ok: true; ended: boolean } | { ok: false; error: EndError };

export type EndHandlerDeps = {
  roles: CampaignRoles;
  combats: CombatStore;
};

/** Ends the combat of a table, for its game master, who says so in the record. */
export function createEndHandler({ roles, combats }: EndHandlerDeps) {
  return async (userId: string, body: unknown): Promise<EndReply> => {
    const request = parseEndBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await roles.roleOf(request.campaignId, userId);
    if (role === null) return { ok: false, error: 'campaign_not_found' };
    if (role !== 'gm') return { ok: false, error: 'forbidden' };
    const combat = await combats.current(request.campaignId);
    if (!combat) return { ok: true, ended: false };
    const events = markerLines(
      { kind: 'person', userId },
      { combatId: combat.id, step: 'end', round: combat.round, reason: 'gm' },
    );
    return { ok: true, ended: await combats.finish(combat.id, events) };
  };
}

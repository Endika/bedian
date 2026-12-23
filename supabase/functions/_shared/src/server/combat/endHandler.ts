// Generated from src/server/combat/endHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CampaignRoles } from '../board/ports.ts';
import { parseCampaignBody } from '../body.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { markerLines } from './combatLog.ts';
import type { CombatStore } from './ports.ts';

export type EndError = 'invalid_request' | 'campaign_not_found' | 'forbidden' | 'unavailable';

/** `ended` is whether there was a combat to end: ending none is not an error. */
export type EndReply = { ok: true; ended: boolean } | { ok: false; error: EndError };

export type EndHandlerDeps = {
  roles: CampaignRoles;
  combats: CombatStore;
};

/** Ends the combat of a table as `actor`, who says so in the record; says whether there was one to end. */
export async function endCombatAs(
  combats: CombatStore,
  actor: EventActor,
  campaignId: string,
): Promise<boolean> {
  const combat = await combats.current(campaignId);
  if (!combat) return false;
  const events = markerLines(actor, {
    combatId: combat.id,
    step: 'end',
    round: combat.round,
    reason: 'gm',
  });
  return combats.finish(combat.id, events);
}

/** Ends the combat of a table, for its game master, who says so in the record. */
export function createEndHandler({ roles, combats }: EndHandlerDeps) {
  return async (userId: string, body: unknown): Promise<EndReply> => {
    const request = parseCampaignBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await roles.roleOf(request.campaignId, userId);
    if (role === null) return { ok: false, error: 'campaign_not_found' };
    if (role !== 'gm') return { ok: false, error: 'forbidden' };
    return {
      ok: true,
      ended: await endCombatAs(combats, { kind: 'person', userId }, request.campaignId),
    };
  };
}

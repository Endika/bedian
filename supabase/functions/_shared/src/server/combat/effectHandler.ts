// Generated from src/server/combat/effectHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import type { BoardReader, ConditionCatalog } from '../board/ports.ts';
import { cellsSeenNow } from '../board/sight.ts';
import type { EventActor } from '../gamelog/ports.ts';
import type { CombatRoller } from './combatRoller.ts';
import { type EffectError, type EffectRequest, type EffectResult, planEffect } from './effectPlan.ts';
import type { Casters, CombatCampaign, CombatStore, Fighters } from './ports.ts';
import { idsFromKey } from './uuidFromKey.ts';

export type EffectReply =
  | { ok: true; result: EffectResult; replayed?: true }
  | {
      ok: false;
      error:
        | EffectError
        | 'board_not_found'
        | 'unavailable'
        | 'turn_moved'
        | 'combat_running'
        | 'conflict';
    };

export type EffectDeps = {
  store: BoardReader;
  combats: CombatStore;
  fighters: Fighters;
  casters: Casters;
  conditions: ConditionCatalog;
  roller: CombatRoller;
  combatFor: ByProfile<CombatPolicy>;
  visionFor: ByProfile<VisionPolicy>;
  sha256: Sha256;
};

/** When the board moves or a combat begins meanwhile. */
const ATTEMPTS = 2;

/** The same `key` writes nothing; a moved board is redone with the same dice. */
export function createEffectCore(deps: EffectDeps) {
  const { store, combats, fighters, casters, conditions, roller, combatFor, visionFor, sha256 } =
    deps;

  return async (
    actor: EventActor,
    campaign: CombatCampaign,
    campaignId: string,
    key: string,
    request: EffectRequest,
  ): Promise<EffectReply> => {
    const policy = combatFor(campaign.profileId);
    const vision = visionFor(campaign.profileId);
    if (!policy || !vision) return { ok: false, error: 'unavailable' };

    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const combat = await combats.current(campaignId);
      if (combat && request.kind === 'feature') return { ok: false, error: 'combat_running' };
      const boardId = combat ? combat.boardId : campaign.activeBoardId;
      const board = boardId ? await store.load(boardId) : null;
      if (!board) return { ok: false, error: 'board_not_found' };
      const ids = idsFromKey(sha256, key);
      const requestKey = await ids();
      if (await combats.done(campaignId, requestKey))
        return { ok: true, result: {}, replayed: true };

      const planned = await planEffect(
        {
          actor,
          policy,
          board,
          fighters,
          casters,
          conditions: await conditions.idsOf(board.profileId),
          seenNow: () => cellsSeenNow(board.map, board.tokens, vision),
          nextId: ids,
          roll: async ({ spec, purpose, visibility }) =>
            roller({
              campaignId,
              rollerId: campaign.ownerId,
              requestKey: await ids(),
              spec,
              purpose,
              visibility,
            }),
        },
        request,
      );
      if (!planned.ok) return planned;
      const { plan } = planned;
      const applied = combat
        ? await combats.apply({
            combatId: combat.id,
            round: combat.round,
            position: combat.position,
            requestKey,
            boardId: board.id,
            boardVersion: board.version,
            tokens: plan.tokens,
            sheets: plan.sheets,
            spent: plan.spent,
            events: plan.events,
          })
        : await combats.applyOutside({
            campaignId,
            boardId: board.id,
            boardVersion: board.version,
            requestKey,
            tokens: plan.tokens,
            sheets: plan.sheets,
            events: plan.events,
          });
      if (applied.applied) return { ok: true, result: plan.result };
      if (applied.reason === 'replayed') return { ok: true, result: {}, replayed: true };
      if (applied.reason === 'turn_moved') return { ok: false, error: 'turn_moved' };
    }
    return { ok: false, error: 'conflict' };
  };
}

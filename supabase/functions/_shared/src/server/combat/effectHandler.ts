// Generated from src/server/combat/effectHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { BoardStore, ConditionCatalog } from '../board/ports.ts';
import type { EventActor } from '../gamelog/ports.ts';
import type { CombatRoller } from './combatRoller.ts';
import { type EffectError, type EffectRequest, type EffectResult, planEffect } from './effectPlan.ts';
import type { CombatCampaign, CombatStore, Fighters } from './ports.ts';
import { idsFromKey } from './uuidFromKey.ts';

export type EffectReply =
  | { ok: true; result: EffectResult; replayed?: true }
  | {
      ok: false;
      error: EffectError | 'board_not_found' | 'unavailable' | 'turn_moved' | 'conflict';
    };

export type EffectDeps = {
  store: BoardStore;
  combats: CombatStore;
  fighters: Fighters;
  conditions: ConditionCatalog;
  roller: CombatRoller;
  /** How a rule profile plays a fight, or null for a profile this server does not know. */
  combatFor(profileId: string): CombatPolicy | null;
  sha256: Sha256;
};

/** The most times an effect is worked out again because the board moved, or a combat began, while it was. */
const ATTEMPTS = 2;

/**
 * What happens to a creature of the table, as `actor`, whether a combat is on or not: it is worked out against the
 * board as it is and written once, with its lines, through the combat when there is one (as part of its turn) and
 * on its own when there is none. `key` is a uuid that names the effect: asking again with it writes nothing and says so,
 * and if the board moved meanwhile the effect is worked out again from the start with the same keys and so the same dice.
 */
export function createEffectCore(deps: EffectDeps) {
  const { store, combats, fighters, conditions, roller, combatFor, sha256 } = deps;

  return async (
    actor: EventActor,
    campaign: CombatCampaign,
    campaignId: string,
    key: string,
    request: EffectRequest,
  ): Promise<EffectReply> => {
    const policy = combatFor(campaign.profileId);
    if (!policy) return { ok: false, error: 'unavailable' };

    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const combat = await combats.current(campaignId);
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
          conditions: (await conditions.idsOf(board.profileId)) ?? [],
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

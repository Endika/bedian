// Generated from src/server/dice/rollHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { DiceSpecError } from '../../domain/dice/DiceSpecError.ts';
import { parseDiceSpec } from '../../domain/dice/parseDiceSpec.ts';
import { rollDice } from '../../domain/dice/rollDice.ts';
import type { Rng } from '../../domain/shared/Rng.ts';
import type { CampaignMembership, RollRow, RollStore } from './ports.ts';
import { parseRollBody } from './rollBody.ts';

export type RollError =
  | 'invalid_request'
  | 'invalid_spec'
  | 'not_member'
  | 'conflict'
  | 'rate_limited'
  | 'campaign_full'
  | 'unavailable';

export type RollReply = { ok: true; roll: RollRow } | { ok: false; error: RollError };

export type RollHandlerDeps = {
  store: RollStore;
  membership: CampaignMembership;
  rng: Rng;
};

/** The animation seed is 32 random bits. */
const SEED_MAX = 2 ** 32 - 1;

/**
 * Rolls dice for a signed-in person. The result comes only from `rng`; the body decides the
 * notation and nothing else. The same `requestKey` always gives back the first roll.
 */
export function createRollHandler({ store, membership, rng }: RollHandlerDeps) {
  return async (userId: string, body: unknown): Promise<RollReply> => {
    const request = parseRollBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if (!(await membership.isMember(request.campaignId, userId))) {
      return { ok: false, error: 'not_member' };
    }
    const replay = await store.findByKey(request.campaignId, request.requestKey);
    if (replay) return sameActor(replay, userId);

    let outcome: ReturnType<typeof rollDice>;
    try {
      outcome = rollDice(parseDiceSpec(request.spec), rng);
    } catch (error) {
      if (error instanceof DiceSpecError) return { ok: false, error: 'invalid_spec' };
      throw error;
    }
    const saved = await store.insert({
      campaign_id: request.campaignId,
      actor_id: userId,
      actor_token_id: null,
      spec: request.spec,
      purpose: request.purpose,
      outcome,
      total: outcome.total,
      success: outcome.success,
      anim_seed: rng.nextInt(0, SEED_MAX),
      visibility: 'public',
      commitment: null,
      source: 'server',
      request_key: request.requestKey,
    });
    if (saved.ok) return { ok: true, roll: saved.roll };
    if (saved.error !== 'duplicate') return { ok: false, error: saved.error };
    // Two requests with the same key raced: the other one won, so this answer is its roll.
    const winner = await store.findByKey(request.campaignId, request.requestKey);
    return winner ? sameActor(winner, userId) : { ok: false, error: 'unavailable' };
  };
}

function sameActor(roll: RollRow, userId: string): RollReply {
  return roll.actor_id === userId ? { ok: true, roll } : { ok: false, error: 'conflict' };
}

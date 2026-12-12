// Generated from src/server/dice/rollHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  canonicalOutcome,
  computeCommitment,
  generateSalt,
  type Sha256,
} from '../../domain/dice/commitment.ts';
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
  | 'forbidden'
  | 'conflict'
  | 'rate_limited'
  | 'campaign_full'
  | 'unavailable';

export type RollReply = { ok: true; roll: RollRow } | { ok: false; error: RollError };

export type RollHandlerDeps = {
  store: RollStore;
  membership: CampaignMembership;
  rng: Rng;
  sha256: Sha256;
  newId(): string;
};

/** The animation seed is 32 random bits. */
const SEED_MAX = 2 ** 32 - 1;

/**
 * Rolls dice for a signed-in person. The result comes only from `rng`; the body decides the
 * notation, the visibility and nothing else. The same `requestKey` always gives back the first roll.
 * A hidden roll is stored sealed: the row holds the commitment and the result waits in its secret.
 */
export function createRollHandler({ store, membership, rng, sha256, newId }: RollHandlerDeps) {
  return async (userId: string, body: unknown): Promise<RollReply> => {
    const request = parseRollBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await membership.roleOf(request.campaignId, userId);
    if (!role) return { ok: false, error: 'not_member' };
    if (request.visibility === 'gm' && role !== 'gm') return { ok: false, error: 'forbidden' };
    const replay = await store.findByKey(request.campaignId, request.requestKey);
    if (replay) return sameActor(replay, userId);

    let outcome: ReturnType<typeof rollDice>;
    try {
      outcome = rollDice(parseDiceSpec(request.spec), rng);
    } catch (error) {
      if (error instanceof DiceSpecError) return { ok: false, error: 'invalid_spec' };
      throw error;
    }
    // The seed is drawn after the dice and from the same source, but it is its own draw: it says
    // nothing about the result, so a sealed roll can show it without giving anything away.
    const animSeed = rng.nextInt(0, SEED_MAX);
    const common = {
      campaign_id: request.campaignId,
      actor_id: userId,
      actor_token_id: null,
      spec: request.spec,
      purpose: request.purpose,
      anim_seed: animSeed,
      visibility: request.visibility,
      source: 'server' as const,
      request_key: request.requestKey,
    };

    let saved: Awaited<ReturnType<RollStore['insert']>>;
    if (request.visibility === 'public') {
      saved = await store.insert({
        ...common,
        outcome,
        total: outcome.total,
        success: outcome.success,
        commitment: null,
        salt: null,
      });
    } else {
      const id = newId();
      const salt = generateSalt(rng);
      const commitment = await computeCommitment(sha256, id, request.spec, outcome, salt);
      saved = await store.insertHidden(
        { ...common, id, outcome: null, total: null, success: null, commitment, salt: null },
        {
          roll_id: id,
          outcome,
          outcome_text: canonicalOutcome(outcome),
          total: outcome.total,
          success: outcome.success,
          salt,
        },
      );
    }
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

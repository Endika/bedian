// Generated from src/server/dice/rollHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  canonicalOutcome,
  computeCommitment,
  generateSalt,
  type Sha256,
} from '../../domain/dice/commitment.ts';
import { DiceSpecError } from '../../domain/dice/DiceSpecError.ts';
import { outcomeFromFaces } from '../../domain/dice/outcomeFromFaces.ts';
import { parseDiceSpec } from '../../domain/dice/parseDiceSpec.ts';
import type { RollOutcome } from '../../domain/dice/RollOutcome.ts';
import { rollDice } from '../../domain/dice/rollDice.ts';
import type { Rng } from '../../domain/shared/Rng.ts';
import type { CampaignMembership, CampaignSettings, RollEvents, RollRow, RollStore } from './ports.ts';
import { parseRollBody, type RollBody } from './rollBody.ts';

export type RollError =
  | 'invalid_request'
  | 'invalid_spec'
  | 'physical_disabled'
  | 'wrong_dice_count'
  | 'face_out_of_range'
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
  settings: CampaignSettings;
  events: RollEvents;
  rng: Rng;
  sha256: Sha256;
  newId(): string;
  /** The AI asks for these rolls, not the person it plays for. */
  byAi?: boolean;
};

/** The animation seed is 32 random bits. */
const SEED_MAX = 2 ** 32 - 1;

/**
 * Rolls dice for a signed-in person. The result comes only from `rng`; the body decides the
 * notation, the visibility and nothing else. The same `requestKey` always gives back the first roll.
 * A physical roll takes its faces from the body and its result from the same domain code; it needs the
 * table's option and is always public. A hidden roll is stored sealed: the row holds the commitment and the result waits in its secret.
 */
export function createRollHandler({
  store,
  membership,
  settings,
  events,
  rng,
  sha256,
  newId,
  byAi = false,
}: RollHandlerDeps) {
  return async (userId: string, body: unknown): Promise<RollReply> => {
    const request = parseRollBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await membership.roleOf(request.campaignId, userId);
    if (!role) return { ok: false, error: 'not_member' };
    if (request.visibility === 'gm' && role !== 'gm') return { ok: false, error: 'forbidden' };
    const replay = await store.findByKey(request.campaignId, request.requestKey);
    if (replay) return sameActor(replay, userId);

    if (request.source === 'physical' && !(await settings.allowsPhysicalDice(request.campaignId))) {
      return { ok: false, error: 'physical_disabled' };
    }

    const drawn = drawOutcome(request, rng);
    if (!drawn.ok) return drawn;
    const { outcome } = drawn;
    // The seed is drawn after the dice and from the same source, but it is its own draw: it says
    // nothing about the result, so a sealed roll can show it without giving anything away.
    // A physical roll has nothing to throw, so its seed is fixed.
    const animSeed = request.source === 'physical' ? 0 : rng.nextInt(0, SEED_MAX);
    const common = {
      campaign_id: request.campaignId,
      actor_id: userId,
      actor_token_id: null,
      spec: request.spec,
      purpose: request.purpose,
      anim_seed: animSeed,
      visibility: request.visibility,
      source: byAi ? ('ai' as const) : request.source,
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
    if (saved.ok) {
      await events.rolled(saved.roll);
      return { ok: true, roll: saved.roll };
    }
    if (saved.error === 'forbidden' && request.source === 'physical') {
      // The gm turned the option off between the check above and the insert.
      return { ok: false, error: 'physical_disabled' };
    }
    if (saved.error !== 'duplicate') return { ok: false, error: saved.error };
    // Two requests with the same key raced: the other one won, so this answer is its roll.
    const winner = await store.findByKey(request.campaignId, request.requestKey);
    return winner ? sameActor(winner, userId) : { ok: false, error: 'unavailable' };
  };
}

type Drawn = { ok: true; outcome: RollOutcome } | { ok: false; error: RollError };

/** The outcome of a request: drawn from the generator, or worked out from the faces a person read. */
function drawOutcome(request: RollBody, rng: Rng): Drawn {
  try {
    const spec = parseDiceSpec(request.spec);
    if (request.faces === null) return { ok: true, outcome: rollDice(spec, rng) };
    const read = outcomeFromFaces(spec, request.faces);
    if (read.ok) return { ok: true, outcome: read.outcome };
    return {
      ok: false,
      error: read.problem === 'wrong_count' ? 'wrong_dice_count' : 'face_out_of_range',
    };
  } catch (error) {
    if (error instanceof DiceSpecError) return { ok: false, error: 'invalid_spec' };
    throw error;
  }
}

function sameActor(roll: RollRow, userId: string): RollReply {
  return roll.actor_id === userId ? { ok: true, roll } : { ok: false, error: 'conflict' };
}

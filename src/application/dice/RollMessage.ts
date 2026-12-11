import type { HitVerdict } from '../../domain/dice/RollOutcome';
import {
  boolean,
  integer,
  list,
  literal,
  Mismatch,
  nullable,
  type Parser,
  shape,
  string,
} from '../character/schema';

export type RolledDieMessage = {
  term: number;
  sides: number;
  value: number;
  discarded: boolean;
};

/** A roll as the client paints it. */
export type RollMessage = {
  id: string;
  campaignId: string;
  actorId: string;
  actorTokenId: string | null;
  spec: string;
  purpose: string;
  dice: RolledDieMessage[];
  total: number;
  success: boolean | null;
  hit: HitVerdict | null;
  animSeed: number;
  visibility: 'public' | 'gm';
  commitment: string | null;
  source: 'server' | 'ai';
  createdAt: string;
};

const die = shape({ term: integer, sides: integer, value: integer, discarded: boolean });

const outcome = shape({
  dice: list(die),
  total: integer,
  success: nullable(boolean),
  hit: nullable(literal<HitVerdict>('hits', 'hits-if-slow', 'miss')),
});

const row = shape({
  id: string,
  campaign_id: string,
  actor_id: string,
  actor_token_id: nullable(string),
  spec: string,
  purpose: string,
  outcome,
  total: integer,
  success: nullable(boolean),
  anim_seed: integer,
  visibility: literal<'public' | 'gm'>('public', 'gm'),
  commitment: nullable(string),
  source: literal<'server' | 'ai'>('server', 'ai'),
  request_key: string,
  created_at: string,
}) satisfies Parser<unknown>;

const UINT32_MAX = 2 ** 32 - 1;

/**
 * Reads a row of `rolls` strictly, or returns null: extra or missing columns, wrong types, a
 * seed outside 32 bits, or a total and verdict that disagree with the stored outcome all fail.
 */
export function rollMessageFromRow(value: unknown): RollMessage | null {
  try {
    const parsed = row(value);
    const { outcome: stored } = parsed;
    if (
      stored.total !== parsed.total ||
      stored.success !== parsed.success ||
      parsed.anim_seed < 0 ||
      parsed.anim_seed > UINT32_MAX
    ) {
      return null;
    }
    return {
      id: parsed.id,
      campaignId: parsed.campaign_id,
      actorId: parsed.actor_id,
      actorTokenId: parsed.actor_token_id,
      spec: parsed.spec,
      purpose: parsed.purpose,
      dice: stored.dice,
      total: parsed.total,
      success: parsed.success,
      hit: stored.hit,
      animSeed: parsed.anim_seed,
      visibility: parsed.visibility,
      commitment: parsed.commitment,
      source: parsed.source,
      createdAt: parsed.created_at,
    };
  } catch (error) {
    if (error instanceof Mismatch) return null;
    throw error;
  }
}

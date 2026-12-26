// Generated from src/application/dice/RollMessage.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { canonicalOutcome } from '../../domain/dice/commitment.ts';
import type { HitVerdict } from '../../domain/dice/RollOutcome.ts';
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
} from '../../domain/shared/schema.ts';

export type RolledDieMessage = {
  term: number;
  sides: number;
  value: number;
  discarded: boolean;
};

export type RollResult = {
  dice: RolledDieMessage[];
  total: number;
  success: boolean | null;
  hit: HitVerdict | null;
};

export type RollVisibility = 'public' | 'gm' | 'self';

/** `server` is its own generator, `ai` the table's AI, `physical` real dice. */
export type RollSource = 'server' | 'ai' | 'physical';

/**
 * `result` is null while a hidden roll is sealed: only its commitment until a gm reveals it, then
 * `result` and `salt` come together.
 */
export type RollMessage = {
  id: string;
  campaignId: string;
  actorId: string;
  actorTokenId: string | null;
  spec: string;
  purpose: string;
  result: RollResult | null;
  animSeed: number;
  visibility: RollVisibility;
  commitment: string | null;
  salt: string | null;
  source: RollSource;
  createdAt: string;
};

export type OpenRoll = RollMessage & { result: RollResult };

export const isOpen = (roll: RollMessage): roll is OpenRoll => roll.result !== null;

export type RollSecret = { rollId: string; result: RollResult; salt: string };

const die = shape({ term: integer, sides: integer, value: integer, discarded: boolean });

const outcome = shape({
  dice: list(die),
  total: integer,
  success: nullable(boolean),
  hit: nullable(literal<HitVerdict>('hits', 'hits-if-slow', 'miss')),
});

const HEX_64 = /^[0-9a-f]{64}$/;

const hex64: Parser<string> = (value) => {
  if (typeof value === 'string' && HEX_64.test(value)) return value;
  throw new Mismatch();
};

/** Named columns: a new one never reaches a page that does not know it. */
export const ROLL_COLUMNS =
  'id, campaign_id, actor_id, actor_token_id, spec, purpose, outcome, total, success, anim_seed, visibility, commitment, salt, source, request_key, created_at';

export const ROLL_SECRET_COLUMNS =
  'roll_id, outcome, outcome_text, total, success, salt, created_at';

const row = shape({
  id: string,
  campaign_id: string,
  actor_id: string,
  actor_token_id: nullable(string),
  spec: string,
  purpose: string,
  outcome: nullable(outcome),
  total: nullable(integer),
  success: nullable(boolean),
  anim_seed: integer,
  visibility: literal<RollVisibility>('public', 'gm', 'self'),
  commitment: nullable(hex64),
  salt: nullable(hex64),
  source: literal<RollSource>('server', 'ai', 'physical'),
  request_key: string,
  created_at: string,
}) satisfies Parser<unknown>;

const secretRow = shape({
  roll_id: string,
  outcome,
  outcome_text: string,
  total: integer,
  success: nullable(boolean),
  salt: hex64,
  created_at: string,
}) satisfies Parser<unknown>;

const UINT32_MAX = 2 ** 32 - 1;

/** A sealed roll has no result, a public one no commitment. */
function consistent(parsed: ReturnType<typeof row>): boolean {
  if (parsed.anim_seed < 0 || parsed.anim_seed > UINT32_MAX) return false;
  // Real dice are never hidden and have nothing to throw.
  if (parsed.source === 'physical' && (parsed.visibility !== 'public' || parsed.anim_seed !== 0)) {
    return false;
  }
  const hidden = parsed.visibility !== 'public';
  if (hidden !== (parsed.commitment !== null)) return false;
  const { outcome: stored } = parsed;
  if (stored === null) {
    return hidden && parsed.total === null && parsed.success === null && parsed.salt === null;
  }
  return (
    stored.total === parsed.total &&
    stored.success === parsed.success &&
    (parsed.salt !== null) === hidden
  );
}

/**
 * Strict: null on extra or missing columns, wrong types, a seed outside 32 bits, a hidden or seeded
 * physical roll, or columns that disagree.
 */
export function rollMessageFromRow(value: unknown): RollMessage | null {
  try {
    const parsed = row(value);
    if (!consistent(parsed)) return null;
    return {
      id: parsed.id,
      campaignId: parsed.campaign_id,
      actorId: parsed.actor_id,
      actorTokenId: parsed.actor_token_id,
      spec: parsed.spec,
      purpose: parsed.purpose,
      result: parsed.outcome,
      animSeed: parsed.anim_seed,
      visibility: parsed.visibility,
      commitment: parsed.commitment,
      salt: parsed.salt,
      source: parsed.source,
      createdAt: parsed.created_at,
    };
  } catch (error) {
    if (error instanceof Mismatch) return null;
    throw error;
  }
}

export function rollSecretFromRow(value: unknown): RollSecret | null {
  try {
    const parsed = secretRow(value);
    const { outcome: stored } = parsed;
    if (
      stored.total !== parsed.total ||
      stored.success !== parsed.success ||
      parsed.outcome_text !== canonicalOutcome(stored)
    ) {
      return null;
    }
    return { rollId: parsed.roll_id, result: stored, salt: parsed.salt };
  } catch (error) {
    if (error instanceof Mismatch) return null;
    throw error;
  }
}

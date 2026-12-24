// Generated from src/server/dice/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RollOutcome } from '../../domain/dice/RollOutcome.ts';

export type RollVisibility = 'public' | 'gm' | 'self';

/** Where the dice came from: the server's generator, the same one when the AI asked for the roll, or a person reading real dice. */
export type RollSource = 'server' | 'ai' | 'physical';

/**
 * A row of `public.rolls`, which is also what the function answers with. A hidden roll is sealed
 * (no result, no salt) until a gm reveals it; a public one always has its result.
 */
export type RollRow = {
  id: string;
  campaign_id: string;
  actor_id: string;
  actor_token_id: string | null;
  spec: string;
  purpose: string;
  outcome: RollOutcome | null;
  total: number | null;
  success: boolean | null;
  anim_seed: number;
  visibility: RollVisibility;
  commitment: string | null;
  salt: string | null;
  source: RollSource;
  request_key: string;
  created_at: string;
};

/** What the handler decides for a public roll; the database adds `id` and `created_at`. */
export type NewRoll = Omit<RollRow, 'id' | 'created_at'>;

/** A hidden roll has its id before it is stored: the commitment covers it. */
export type NewHiddenRoll = Omit<RollRow, 'created_at'>;

/** A row of `public.roll_secrets`, without the date. */
export type RollSecretRow = {
  roll_id: string;
  outcome: RollOutcome;
  /** The canonical text of the outcome, which the commitment hashes. */
  outcome_text: string;
  total: number;
  success: boolean | null;
  salt: string;
};

export type StoreFailure =
  'duplicate' | 'rate_limited' | 'campaign_full' | 'forbidden' | 'unavailable';

export type InsertResult = { ok: true; roll: RollRow } | { ok: false; error: StoreFailure };

export type RevealResult =
  { ok: true; roll: RollRow } | { ok: false; error: 'forbidden' | 'unavailable' };

export type RollStore = {
  findByKey(campaignId: string, requestKey: string): Promise<RollRow | null>;
  insert(roll: NewRoll): Promise<InsertResult>;
  /** Stores a sealed roll and its secret together, or neither. */
  insertHidden(roll: NewHiddenRoll, secret: RollSecretRow): Promise<InsertResult>;
};

/** The results of the rolls that are still sealed, which only the server reads. */
export type RollSecrets = {
  /** The secret of a sealed roll, or null when there is none. */
  secretOf(rollId: string): Promise<RollSecretRow | null>;
};

export type RevealStore = {
  /** Copies the secret into the public row if `userId` is a gm of its campaign and the roll is a gm roll. */
  reveal(rollId: string, userId: string): Promise<RevealResult>;
};

/** What a roll leaves in the record of the game; it never fails the roll, which is already stored. */
export type RollEvents = {
  rolled(roll: RollRow): Promise<void>;
  /** `userId` is the gm who revealed it. */
  revealed(roll: RollRow, userId: string): Promise<void>;
};

export type CampaignRole = 'gm' | 'player';

export type CampaignSettings = {
  /** Whether the table lets its members write down what real dice showed. */
  allowsPhysicalDice(campaignId: string): Promise<boolean>;
};

export type CampaignMembership = {
  /** The person's role in the campaign, or null if they are not a member. */
  roleOf(campaignId: string, userId: string): Promise<CampaignRole | null>;
};

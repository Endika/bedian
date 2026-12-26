// Generated from src/server/dice/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RollOutcome } from '../../domain/dice/RollOutcome.ts';

export type RollVisibility = 'public' | 'gm' | 'self';

export type RollSource = 'server' | 'ai' | 'physical';

/** A hidden roll is sealed (no result, no salt) until a gm reveals it. */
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

/** The database adds `id` and `created_at`. */
export type NewRoll = Omit<RollRow, 'id' | 'created_at'>;

/** The id exists before storing, as the commitment covers it. */
export type NewHiddenRoll = Omit<RollRow, 'created_at'>;

export type RollSecretRow = {
  roll_id: string;
  outcome: RollOutcome;
  /** The commitment hashes it. */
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
  /** Both or neither. */
  insertHidden(roll: NewHiddenRoll, secret: RollSecretRow): Promise<InsertResult>;
};

/** Only the server reads them. */
export type RollSecrets = {
  /** Null when there is none. */
  secretOf(rollId: string): Promise<RollSecretRow | null>;
};

export type RevealStore = {
  /** Only if `userId` is a gm of its campaign and it is a gm roll. */
  reveal(rollId: string, userId: string): Promise<RevealResult>;
};

/** Never fails the roll, which is already stored. */
export type RollEvents = {
  rolled(roll: RollRow): Promise<void>;
  /** `userId` is the gm who revealed it. */
  revealed(roll: RollRow, userId: string): Promise<void>;
};

export type CampaignRole = 'gm' | 'player';

export type CampaignSettings = {
  allowsPhysicalDice(campaignId: string): Promise<boolean>;
};

export type CampaignMembership = {
  /** Null if not a member. */
  roleOf(campaignId: string, userId: string): Promise<CampaignRole | null>;
};

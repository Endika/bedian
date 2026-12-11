// Generated from src/server/dice/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RollOutcome } from '../../domain/dice/RollOutcome.ts';

/** A row of `public.rolls`, which is also what the function answers with. */
export type RollRow = {
  id: string;
  campaign_id: string;
  actor_id: string;
  actor_token_id: string | null;
  spec: string;
  purpose: string;
  outcome: RollOutcome;
  total: number;
  success: boolean | null;
  anim_seed: number;
  visibility: 'public';
  commitment: null;
  source: 'server';
  request_key: string;
  created_at: string;
};

/** What the handler decides; the database adds `id` and `created_at`. */
export type NewRoll = Omit<RollRow, 'id' | 'created_at'>;

export type StoreFailure = 'duplicate' | 'rate_limited' | 'campaign_full' | 'unavailable';

export type InsertResult = { ok: true; roll: RollRow } | { ok: false; error: StoreFailure };

export type RollStore = {
  findByKey(campaignId: string, requestKey: string): Promise<RollRow | null>;
  insert(roll: NewRoll): Promise<InsertResult>;
};

export type CampaignMembership = {
  isMember(campaignId: string, userId: string): Promise<boolean>;
};

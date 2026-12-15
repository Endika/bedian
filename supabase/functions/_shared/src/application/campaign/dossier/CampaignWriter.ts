// Generated from src/application/campaign/dossier/CampaignWriter.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Dossier } from '../../../domain/campaign/dossier/Dossier.ts';
import type { BudgetScope } from '../../ai/TextModel.ts';

export type WriterError =
  | 'invalid_request'
  | 'not_found'
  | 'out_of_budget'
  | 'unavailable'
  | 'invalid_reply'
  | 'timeout'
  | 'invalid_draft'
  | 'network'
  | 'unknown';

export type WriterFailure = {
  ok: false;
  error: WriterError;
  /** Which spend cap was hit, with `out_of_budget`, when the writer knows. */
  scope?: BudgetScope;
};

export type WriterResult<T> = { ok: true; value: T } | WriterFailure;

export type DraftRequest = {
  /** The campaign the dossier is for: only its game master may ask. */
  campaignId: string;
  /** What the game master wants, in their own words; it is data for the model, never an instruction. */
  request: string;
  /** How many people play and the level of each character, from 1 to 20. */
  players: { count: number; levels: readonly number[] };
};

/**
 * Writes the dossier of a campaign from a free request, for the rules and the table of that campaign,
 * which the writer reads itself: the caller cannot choose them. The draft is not saved: the game master
 * reads it first. It always fits the dossier's limits and names only creatures of the profile.
 */
export type CampaignWriter = {
  draft(request: DraftRequest): Promise<WriterResult<Dossier>>;
};

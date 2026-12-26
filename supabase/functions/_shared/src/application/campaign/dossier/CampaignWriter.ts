// Generated from src/application/campaign/dossier/CampaignWriter.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Town, Townsperson } from '../../../domain/ambient/Town.ts';
import type { GridMap } from '../../../domain/board/GridMap.ts';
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
  | 'not_configured'
  | 'bridge_down'
  | 'network'
  | 'unknown';

export type WriterFailure = {
  ok: false;
  error: WriterError;
  scope?: BudgetScope;
};

export type WriterResult<T> = { ok: true; value: T } | WriterFailure;

export type DraftRequest = {
  /** Only its game master may ask. */
  campaignId: string;
  /** Data for the model, never an instruction. */
  request: string;
  players: { count: number; levels: readonly number[] };
  /** What is written in it comes back unchanged. */
  dossier?: Dossier;
};

export type MapDraftRequest = {
  /** Only its game master may ask. */
  campaignId: string;
  /** Data for the model, never an instruction. */
  request: string;
  secrets?: boolean;
  /** The party goes there now, so the way in is on their side. */
  arriving?: boolean;
};

export type TownDraftRequest = {
  campaignId: string;
  /** Data for the model, never an instruction. */
  request: string;
  count: number;
  /** They come back the same, with something to say. */
  people: readonly Townsperson[];
  /** No townsperson gets one of these names. */
  cast: readonly string[];
};

export type GeneratedMap = { name: string; map: GridMap };

/**
 * The writer reads the campaign's rules itself: the caller cannot choose them. Not saved; fits the
 * limits and names only creatures of the profile.
 */
export type CampaignWriter = {
  draft(request: DraftRequest): Promise<WriterResult<Dossier>>;
  /**
   * A program turns the AI's description into cells, so the map passes the rules; no tokens, not
   * saved.
   */
  draftMap(request: MapDraftRequest): Promise<WriterResult<GeneratedMap>>;
  draftTown(request: TownDraftRequest): Promise<WriterResult<Town>>;
};

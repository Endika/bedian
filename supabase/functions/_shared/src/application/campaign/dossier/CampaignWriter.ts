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
  /** The dossier to complete: what is written in it comes back the same. Without one, a new one is written. */
  dossier?: Dossier;
};

export type MapDraftRequest = {
  /** The campaign the map is for: only its game master may ask. */
  campaignId: string;
  /** The place, in the game master's own words; it is data for the model, never an instruction. */
  request: string;
  /** Whether the map may have traps, secrets and secret doors; off when it is left out. */
  secrets?: boolean;
  /** Whether the party is about to go there from where it stands, so that the way in is on that side. */
  arriving?: boolean;
};

export type TownDraftRequest = {
  /** The campaign the place is of: only its game master may ask. */
  campaignId: string;
  /** The place, in the game master's own words; it is data for the model, never an instruction. */
  request: string;
  /** How many people it is to have in all, up to `MAX_TOWNSFOLK`. */
  count: number;
  /** The people the game master wrote, who come back the same with something to say. */
  people: readonly Townsperson[];
  /** The names of the people of the story, who are others: nobody of the place is given one of them. */
  cast: readonly string[];
};

/** A map the writer drew, with the name it gives the place. */
export type GeneratedMap = { name: string; map: GridMap };

/**
 * Writes the dossier of a campaign from a free request, for the rules and the table of that campaign,
 * which the writer reads itself: the caller cannot choose them. The draft is not saved: the game master
 * reads it first. It always fits the dossier's limits and names only creatures of the profile.
 */
export type CampaignWriter = {
  draft(request: DraftRequest): Promise<WriterResult<Dossier>>;
  /**
   * Draws a simple map of a place, from rooms, doors and lights that the AI describes and a program
   * turns into cells: the map is always one that the rules of every map accept, with no tokens. It
   * is not saved: the game master reads it in the editor first.
   */
  draftMap(request: MapDraftRequest): Promise<WriterResult<GeneratedMap>>;
  /** Writes the ordinary people of a place and what they talk about. It is not saved. */
  draftTown(request: TownDraftRequest): Promise<WriterResult<Town>>;
};

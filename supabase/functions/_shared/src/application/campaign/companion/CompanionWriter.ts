// Generated from src/application/campaign/companion/CompanionWriter.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../../domain/character/Character.ts';
import type { CompanionPersonality } from '../../../domain/character/companionPersonality.ts';
import type { SeatResult } from '../CampaignSeats.ts';
import type { WriterResult } from '../dossier/CampaignWriter.ts';

/**
 * Accepted by the sheet wizard under the campaign's rules; `character.personality` repeats the six
 * texts in the sheet's five fields.
 */
export type GeneratedCompanion = {
  character: Character;
  personality: CompanionPersonality;
};

export type CompanionDraftRequest = {
  /** Only its game master may ask. */
  campaignId: string;
  /** Data for the model, never an instruction. */
  concept: string;
  level: number;
};

export type SavedCompanion = { seatId: string; characterId: string };

export type CompanionWriter = {
  draft(request: CompanionDraftRequest): Promise<WriterResult<GeneratedCompanion>>;
  /**
   * Game master only; the character becomes theirs and takes an AI seat. `too_many` past
   * `MAX_AI_COMPANIONS` or the table's seats.
   */
  save(campaignId: string, companion: GeneratedCompanion): Promise<SeatResult<SavedCompanion>>;
};

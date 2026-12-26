import type { Character } from '../../../domain/character/Character';
import type { CompanionPersonality } from '../../../domain/character/companionPersonality';
import type { SeatResult } from '../CampaignSeats';
import type { WriterResult } from '../dossier/CampaignWriter';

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

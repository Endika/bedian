// Generated from src/application/campaign/companion/CompanionWriter.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../../domain/character/Character.ts';
import type { CompanionPersonality } from '../../../domain/character/companionPersonality.ts';
import type { SeatResult } from '../CampaignSeats.ts';
import type { WriterResult } from '../dossier/CampaignWriter.ts';

/**
 * A companion the AI invented: a character that the wizard of the character sheet would have
 * accepted for the rules of the campaign, at the level asked, and the six texts of its personality.
 * `character.personality` holds the same texts in the five fields of the sheet.
 */
export type GeneratedCompanion = {
  character: Character;
  personality: CompanionPersonality;
};

export type CompanionDraftRequest = {
  /** The campaign the companion is for: only its game master may ask. */
  campaignId: string;
  /** What the game master wants, in their own words; it is data for the model, never an instruction. */
  concept: string;
  /** The level of the companion, from 1 to 20. */
  level: number;
};

export type SavedCompanion = { seatId: string; characterId: string };

/**
 * Creates companions of the AI for a table. The rules and the table's settings are those of the
 * campaign, which the writer reads itself: the caller cannot choose them.
 */
export type CompanionWriter = {
  /** The draft is not saved: the game master reads it first. Only the options of the campaign's profile come out. */
  draft(request: CompanionDraftRequest): Promise<WriterResult<GeneratedCompanion>>;
  /**
   * Gives the companion to the table: the character becomes the game master's and takes a free AI
   * seat, or a new one. Only the game master; at most `MAX_AI_COMPANIONS` companions, and at most the
   * seats of the table (`too_many`).
   */
  save(campaignId: string, companion: GeneratedCompanion): Promise<SeatResult<SavedCompanion>>;
};

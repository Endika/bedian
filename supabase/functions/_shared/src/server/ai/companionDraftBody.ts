// Generated from src/server/ai/companionDraftBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isCleanText } from '../../domain/board/cleanText.ts';
import { MAX_CONCEPT_LENGTH } from '../../domain/campaign/companion/companionRequest.ts';
import { MAX_CHARACTER_LEVEL } from '../../domain/campaign/dossier/draftRequest.ts';
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';

export type CompanionDraftBody = { campaignId: string; concept: string; level: number };

/**
 * Reads the body of a request to draft a companion, or returns null. Only the known fields are read:
 * the rule profile and the table settings are the campaign's own, read by the server, never the caller's.
 */
export function parseCompanionDraftBody(body: unknown): CompanionDraftBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, concept, level } = body;
  if (!isUuid(campaignId) || typeof concept !== 'string') return null;
  const text = concept.trim();
  if (text === '' || [...text].length > MAX_CONCEPT_LENGTH || !isCleanText(text)) return null;
  if (!Number.isInteger(level) || Number(level) < 1 || Number(level) > MAX_CHARACTER_LEVEL) {
    return null;
  }
  return { campaignId: campaignId.toLowerCase(), concept: text, level: level as number };
}

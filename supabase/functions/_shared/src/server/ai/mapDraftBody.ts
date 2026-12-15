// Generated from src/server/ai/mapDraftBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isCleanText } from '../../domain/board/cleanText.ts';
import { MAX_MAP_REQUEST_LENGTH } from '../../domain/board/plan/mapRequest.ts';
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';

export type MapDraftBody = { campaignId: string; request: string };

/**
 * Reads the body of a request to draft a map, or returns null. Only the known fields are read: the
 * table settings are the campaign's own, read by the server, never the caller's.
 */
export function parseMapDraftBody(body: unknown): MapDraftBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, request } = body;
  if (!isUuid(campaignId) || typeof request !== 'string') return null;
  const text = request.trim();
  if (text === '' || [...text].length > MAX_MAP_REQUEST_LENGTH || !isCleanText(text)) return null;
  return { campaignId: campaignId.toLowerCase(), request: text };
}

import { isCleanText } from '../../domain/board/cleanText';
import { MAX_MAP_REQUEST_LENGTH } from '../../domain/board/plan/mapRequest';
import { isUuid } from '../ids';
import { isRecord } from '../record';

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

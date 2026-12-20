import { isCleanText } from '../../domain/board/cleanText';
import { MAX_MAP_REQUEST_LENGTH } from '../../domain/board/plan/mapRequest';
import { isUuid } from '../ids';
import { isRecord } from '../record';

export type MapDraftBody = { campaignId: string; request: string; secrets: boolean };

/**
 * Reads the body of a request to draft a map, or returns null. Only the known fields are read: the
 * table settings are the campaign's own, read by the server, never the caller's. A map has traps and
 * secrets only when `secrets` is true; a body without it, as an older web app sends, asks for none.
 */
export function parseMapDraftBody(body: unknown): MapDraftBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, request, secrets } = body;
  if (!isUuid(campaignId) || typeof request !== 'string') return null;
  const text = request.trim();
  if (text === '' || [...text].length > MAX_MAP_REQUEST_LENGTH || !isCleanText(text)) return null;
  return { campaignId: campaignId.toLowerCase(), request: text, secrets: secrets === true };
}

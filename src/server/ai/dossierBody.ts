import { isCleanText } from '../../domain/board/cleanText';
import {
  MAX_CHARACTER_LEVEL,
  MAX_PLAYERS,
  MAX_REQUEST_LENGTH,
} from '../../domain/campaign/dossier/draftRequest';
import { isUuid } from '../ids';
import { isRecord } from '../record';

export type DossierBody = {
  campaignId: string;
  request: string;
  players: { count: number; levels: number[] };
};

const isLevel = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 1 && Number(value) <= MAX_CHARACTER_LEVEL;

function readPlayers(value: unknown): DossierBody['players'] | null {
  if (!isRecord(value)) return null;
  const { count, levels } = value;
  if (!Number.isInteger(count) || Number(count) < 1 || Number(count) > MAX_PLAYERS) return null;
  if (!Array.isArray(levels) || levels.length !== count || !levels.every(isLevel)) return null;
  return { count: count as number, levels };
}

/**
 * Reads the body of a request to draft a dossier, or returns null. Only the known fields are read:
 * the rule profile and the table settings are the campaign's own, read by the server, never the caller's.
 */
export function parseDossierBody(body: unknown): DossierBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, request } = body;
  if (!isUuid(campaignId) || typeof request !== 'string') return null;
  const text = request.trim();
  if (text === '' || [...text].length > MAX_REQUEST_LENGTH || !isCleanText(text)) return null;
  const players = readPlayers(body.players);
  if (!players) return null;
  return { campaignId: campaignId.toLowerCase(), request: text, players };
}

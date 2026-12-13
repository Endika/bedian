// Generated from src/server/ai/gmBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isCleanText } from '../../domain/board/cleanText.ts';
import { isUuid } from '../ids.ts';

export const MAX_INPUT_LENGTH = 500;

export type GmBody = {
  campaignId: string;
  boardId: string;
  /** What the person said or did to prompt the turn, or null for a turn that just goes on. */
  input: string | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reads the body of a game master turn, or returns null. Only the known fields are read. */
export function parseGmBody(body: unknown): GmBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, boardId, input } = body;
  if (!isUuid(campaignId) || !isUuid(boardId)) return null;
  if (input === undefined || input === null) {
    return { campaignId: campaignId.toLowerCase(), boardId: boardId.toLowerCase(), input: null };
  }
  if (typeof input !== 'string') return null;
  const text = input.trim();
  if (text === '' || [...text].length > MAX_INPUT_LENGTH || !isCleanText(text)) return null;
  return { campaignId: campaignId.toLowerCase(), boardId: boardId.toLowerCase(), input: text };
}

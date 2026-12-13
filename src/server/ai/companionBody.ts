import { isUuid } from '../ids';
import { isRecord } from '../record';

export type CompanionBody = { campaignId: string; boardId: string; companionId: string };

/** Reads the body of a companion turn, or returns null. Only the known fields are read. */
export function parseCompanionBody(body: unknown): CompanionBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, boardId, companionId } = body;
  if (!isUuid(campaignId) || !isUuid(boardId) || !isUuid(companionId)) return null;
  return {
    campaignId: campaignId.toLowerCase(),
    boardId: boardId.toLowerCase(),
    companionId: companionId.toLowerCase(),
  };
}

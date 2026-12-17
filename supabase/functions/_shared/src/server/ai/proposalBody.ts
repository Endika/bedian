// Generated from src/server/ai/proposalBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { APPROVE_ACTION } from '../../domain/campaign/proposal/proposalRequest.ts';
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';

/** The most blocks a narration has; the database repeats it. */
const MAX_EDITED_BLOCKS = 40;

export type ApproveBody = {
  campaignId: string;
  proposalId: string;
  /**
   * The text of each block as the gm settled on it, in order, or null for a block the gm removed;
   * null instead of the list to publish the proposal as it is.
   */
  texts: (string | null)[] | null;
};

/** Reads the body of an approval, or returns null. Only the known fields are read. */
export function parseApproveBody(body: unknown): ApproveBody | null {
  if (!isRecord(body) || body.action !== APPROVE_ACTION) return null;
  const { campaignId, proposalId, texts } = body;
  if (!isUuid(campaignId) || !isUuid(proposalId)) return null;
  const ids = { campaignId: campaignId.toLowerCase(), proposalId: proposalId.toLowerCase() };
  if (texts === undefined || texts === null) return { ...ids, texts: null };
  if (
    !Array.isArray(texts) ||
    texts.length > MAX_EDITED_BLOCKS ||
    !texts.every((text) => text === null || typeof text === 'string')
  ) {
    return null;
  }
  return { ...ids, texts };
}

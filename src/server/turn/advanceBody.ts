import { isUuid } from '../ids';
import { isRecord } from '../record';

export type AdvanceBody = { campaignId: string };

/** Reads the body of an `advance`, or returns null. Only the known field is read. */
export function parseAdvanceBody(body: unknown): AdvanceBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  return { campaignId: body.campaignId.toLowerCase() };
}

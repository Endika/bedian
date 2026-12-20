import { isUuid } from '../ids';
import { isRecord } from '../record';

export type OpenStoryBody = { campaignId: string };

/** Reads the body of an `open`, or returns null. Only the known field is read. */
export function parseOpenStoryBody(body: unknown): OpenStoryBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  return { campaignId: body.campaignId.toLowerCase() };
}

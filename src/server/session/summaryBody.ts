import { MAX_SESSION_NUMBER } from '../../domain/campaign/sessionRequest';
import { isUuid } from '../ids';
import { isRecord } from '../record';

export type SummaryBody = { campaignId: string; number: number; retry: boolean };

/**
 * Reads the body of a request to write the summaries of a session, or returns null. Only the known fields
 * are read; `retry` is false unless it is `true`, and asks for a failed summary to be tried again.
 */
export function parseSummaryBody(body: unknown): SummaryBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  const { number, retry } = body;
  if (!Number.isInteger(number) || Number(number) < 1 || Number(number) > MAX_SESSION_NUMBER) {
    return null;
  }
  if (retry !== undefined && typeof retry !== 'boolean') return null;
  return {
    campaignId: body.campaignId.toLowerCase(),
    number: number as number,
    retry: retry === true,
  };
}

// Generated from src/server/turn/advanceBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';

export type AdvanceBody = { campaignId: string };

/** Reads the body of an `advance`, or returns null. Only the known field is read. */
export function parseAdvanceBody(body: unknown): AdvanceBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  return { campaignId: body.campaignId.toLowerCase() };
}

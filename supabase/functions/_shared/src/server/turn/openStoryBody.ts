// Generated from src/server/turn/openStoryBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';

export type OpenStoryBody = { campaignId: string };

/** Reads the body of an `open`, or returns null. Only the known field is read. */
export function parseOpenStoryBody(body: unknown): OpenStoryBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  return { campaignId: body.campaignId.toLowerCase() };
}

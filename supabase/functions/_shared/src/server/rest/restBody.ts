// Generated from src/server/rest/restBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';

/** The most people one rest is asked for: a table never has more characters than a board has tokens. */
export const MAX_RESTERS = 100;

/** The most days a campaign counts, as the database allows. */
const MAX_DAY = 100_000;

export type ViewBody = { campaignId: string };

export type PreviewBody = { campaignId: string; characterIds: string[] | null };

export type ApplyBody = PreviewBody & { requestKey: string; day: number };

/** The ids of the characters that rest, each once, or null when the body leaves them out, or `undefined` for a list that is not one. */
const characterIdsOf = (value: unknown): string[] | null | undefined => {
  if (value === undefined) return null;
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_RESTERS) return undefined;
  if (!value.every(isUuid)) return undefined;
  const ids = value.map((id: string) => id.toLowerCase());
  return new Set(ids).size === ids.length ? ids : undefined;
};

/** Reads the body of a view request, or returns null. */
export function parseViewBody(body: unknown): ViewBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  return { campaignId: body.campaignId.toLowerCase() };
}

/**
 * Reads the body of a preview request, or returns null: the campaign, and who rests. Without the people it is
 * all of the table that can.
 */
export function parsePreviewBody(body: unknown): PreviewBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  const characterIds = characterIdsOf(body.characterIds);
  if (characterIds === undefined) return null;
  return { campaignId: body.campaignId.toLowerCase(), characterIds };
}

/**
 * Reads the body of an apply request, or returns null: as a preview, with the key of the attempt and the day the
 * person saw, which is the one that ends. Nothing else is read: dice, hit points and amounts are the server's.
 */
export function parseApplyBody(body: unknown): ApplyBody | null {
  const preview = parsePreviewBody(body);
  if (!preview) return null;
  const { requestKey, day } = body as Record<string, unknown>;
  if (!isUuid(requestKey)) return null;
  if (!Number.isInteger(day) || (day as number) < 1 || (day as number) > MAX_DAY) return null;
  return { ...preview, requestKey: requestKey.toLowerCase(), day: day as number };
}

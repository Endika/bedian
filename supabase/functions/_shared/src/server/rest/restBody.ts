// Generated from src/server/rest/restBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';

/** The most people one rest is asked for: a table never has more characters than a board has tokens. */
export const MAX_RESTERS = 100;

/** The most days a campaign counts, as the database allows. */
const MAX_DAY = 100_000;

/** The most sides a die of the rules has, as the database allows. */
const MAX_SIDES = 100;

/** A rest is long, which ends the day, or short, which does not. */
export type RestKind = 'long' | 'short';

/** Who asks, and for which character when they want to see its hit dice. */
export type ViewBody = { campaignId: string; characterId: string | null };

export type PreviewBody = { campaignId: string; characterIds: string[] | null };

export type ApplyBody = PreviewBody & {
  requestKey: string;
  day: number;
  kind: RestKind;
  /** Whether something stopped the rest before it was over. */
  interrupted: boolean;
};

export type SpendBody = {
  campaignId: string;
  characterId: string;
  requestKey: string;
  /** The sides of the hit die to spend. */
  sides: number;
};

/** The ids of the characters that rest, each once, or null when the body leaves them out, or `undefined` for a list that is not one. */
const characterIdsOf = (value: unknown): string[] | null | undefined => {
  if (value === undefined) return null;
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_RESTERS) return undefined;
  if (!value.every(isUuid)) return undefined;
  const ids = value.map((id: string) => id.toLowerCase());
  return new Set(ids).size === ids.length ? ids : undefined;
};

/** Reads the body of a view request, or returns null: the campaign, and optionally the character it asks about. */
export function parseViewBody(body: unknown): ViewBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  const { characterId } = body;
  if (characterId === undefined)
    return { campaignId: body.campaignId.toLowerCase(), characterId: null };
  if (!isUuid(characterId)) return null;
  return { campaignId: body.campaignId.toLowerCase(), characterId: characterId.toLowerCase() };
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
 * Reads the body of an apply request, or returns null: as a preview, with the key of the attempt, the day the
 * person saw, the kind of rest (long when it says none) and whether it was interrupted. Nothing else is read: dice,
 * hit points and amounts are the server's.
 */
export function parseApplyBody(body: unknown): ApplyBody | null {
  const preview = parsePreviewBody(body);
  if (!preview) return null;
  const { requestKey, day, kind = 'long', interrupted = false } = body as Record<string, unknown>;
  if (!isUuid(requestKey)) return null;
  if (!Number.isInteger(day) || (day as number) < 1 || (day as number) > MAX_DAY) return null;
  if (kind !== 'long' && kind !== 'short') return null;
  if (typeof interrupted !== 'boolean') return null;
  return {
    ...preview,
    requestKey: requestKey.toLowerCase(),
    day: day as number,
    kind,
    interrupted,
  };
}

/** Reads the body of a spend request, or returns null: the character, the die and the key of the attempt. */
export function parseSpendBody(body: unknown): SpendBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, characterId, requestKey, sides } = body;
  if (!isUuid(campaignId) || !isUuid(characterId) || !isUuid(requestKey)) return null;
  if (!Number.isInteger(sides) || (sides as number) < 2 || (sides as number) > MAX_SIDES)
    return null;
  return {
    campaignId: campaignId.toLowerCase(),
    characterId: characterId.toLowerCase(),
    requestKey: requestKey.toLowerCase(),
    sides: sides as number,
  };
}

// Generated from src/server/rest/restBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Intake, Share, Surroundings } from '../../domain/mechanics/NeedsPolicy.ts';
import { MAX_DAY, MAX_JOURNEY_DAYS } from '../../domain/mechanics/RestPolicy.ts';
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';
import type { NeedsMode } from './ports.ts';

/** The most people one rest is asked for: a table never has more characters than a board has tokens. */
export const MAX_RESTERS = 100;

/** `MAX_RESTERS` ids and the rest of the body fit with room to spare. */
export const MAX_BODY_BYTES = 8192;

/** The most sides a die of the rules has, as the database allows. */
const MAX_SIDES = 100;

/** A rest is long, which ends the day, or short, which does not; a night without sleep ends the day with no rest. */
export type RestKind = 'long' | 'short' | 'sleepless';

/** Who asks, and for which character when they want to see its hit dice. */
export type ViewBody = { campaignId: string; characterId: string | null };

/** What the game master says of the day: whether there is food here and water near, and what somebody really had. */
export type PreviewBody = {
  campaignId: string;
  characterIds: string[] | null;
  surroundings: Surroundings;
  kind: RestKind;
  /** The days it closes in a row: one for a night, more for a journey. */
  days: number;
};

export type ApplyBody = PreviewBody & {
  requestKey: string;
  day: number;
  kind: RestKind;
  /** Whether something stopped the rest before it was over. */
  interrupted: boolean;
  /** Whether the game master accepts that somebody dies of hunger, thirst or lack of sleep. */
  confirmDeaths: boolean;
};

export type NeedsBody = { campaignId: string; mode: NeedsMode };

export type SleepBody = { campaignId: string; on: boolean };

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

const SHARES: readonly Share[] = ['all', 'half', 'little', 'none'];

const shareOf = (value: unknown): Share | null => SHARES.find((share) => share === value) ?? null;

/** What the game master says somebody got, by id, or `undefined` for what is not a list of that. */
function correctionsOf(value: unknown): Record<string, Partial<Intake>> | undefined {
  if (value === undefined) return {};
  if (!isRecord(value)) return undefined;
  const entries = Object.entries(value);
  if (entries.length > MAX_RESTERS) return undefined;
  const corrections: Record<string, Partial<Intake>> = {};
  for (const [id, got] of entries) {
    if (!isUuid(id) || !isRecord(got)) return undefined;
    const food = shareOf(got.food);
    const water = shareOf(got.water);
    if ((got.food !== undefined && food === null) || (got.water !== undefined && water === null)) {
      return undefined;
    }
    corrections[id.toLowerCase()] = {
      ...(food === null ? {} : { food }),
      ...(water === null ? {} : { water }),
    };
  }
  return corrections;
}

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
 * all of the table that can. The kind of rest is long when it says none, and a short one lasts no more than a day.
 */
export function parsePreviewBody(body: unknown): PreviewBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  const characterIds = characterIdsOf(body.characterIds);
  const { foodHere = false, waterNear = true, kind = 'long', days = 1 } = body;
  const corrections = correctionsOf(body.corrections);
  if (characterIds === undefined || corrections === undefined) return null;
  if (typeof foodHere !== 'boolean' || typeof waterNear !== 'boolean') return null;
  if (kind !== 'long' && kind !== 'short' && kind !== 'sleepless') return null;
  if (!Number.isInteger(days) || (days as number) < 1 || (days as number) > MAX_JOURNEY_DAYS) {
    return null;
  }
  if (kind === 'short' && days !== 1) return null;
  return {
    campaignId: body.campaignId.toLowerCase(),
    characterIds,
    surroundings: { foodHere, waterNear, corrections },
    kind,
    days: days as number,
  };
}

/**
 * Reads the body of an apply request, or returns null: as a preview, with the key of the attempt, the day the
 * person saw and whether it was interrupted, which a journey or a night without sleep cannot be. Nothing else is read: dice,
 * hit points and amounts are the server's.
 */
export function parseApplyBody(body: unknown): ApplyBody | null {
  const preview = parsePreviewBody(body);
  if (!preview) return null;
  const {
    requestKey,
    day,
    interrupted = false,
    confirmDeaths = false,
  } = body as Record<string, unknown>;
  if (!isUuid(requestKey)) return null;
  if (!Number.isInteger(day) || (day as number) < 1 || (day as number) > MAX_DAY) return null;
  if (typeof interrupted !== 'boolean' || typeof confirmDeaths !== 'boolean') return null;
  if (interrupted && (preview.kind === 'sleepless' || preview.days > 1)) return null;
  return {
    ...preview,
    requestKey: requestKey.toLowerCase(),
    day: day as number,
    interrupted,
    confirmDeaths,
  };
}

/** Reads the body of a request to count food and water, or to stop counting them, or returns null. */
export function parseNeedsBody(body: unknown): NeedsBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  const { mode } = body;
  if (mode !== 'off' && mode !== 'count') return null;
  return { campaignId: body.campaignId.toLowerCase(), mode };
}

/** Reads the body of a request to ask a save for the nights without a long rest, or to stop asking it, or returns null. */
export function parseSleepBody(body: unknown): SleepBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId) || typeof body.on !== 'boolean') return null;
  return { campaignId: body.campaignId.toLowerCase(), on: body.on };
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

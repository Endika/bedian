// Generated from src/server/combat/combatBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';

/** The most creatures one combat starts with: what the database holds, and what the rolls of a minute allow. */
export const MAX_COMBATANTS = 100;

const MAX_ROUND = 10_000;

export type StartBody = {
  campaignId: string;
  requestKey: string;
  tokenIds: string[];
  surprised: string[];
};

export type EndTurnBody = {
  campaignId: string;
  requestKey: string;
  round: number;
  position: number;
};

export type EndBody = { campaignId: string };

export type HoldBody = { campaignId: string; tokenId: string; hold: boolean };

export type ViewBody = { campaignId: string; viewer: string };

const lowerIds = (value: unknown): string[] | null => {
  if (!Array.isArray(value) || !value.every(isUuid)) return null;
  const ids = value.map((id: string) => id.toLowerCase());
  return new Set(ids).size === ids.length ? ids : null;
};

/**
 * Reads the body of a start request, or returns null: the ids of the tokens that fight, each once and
 * at most `MAX_COMBATANTS` of them, and of those the ones that are surprised, which must be among them.
 * Nothing else is read: the rolls, the order and who plays what are decided by the server.
 */
export function parseStartBody(body: unknown): StartBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, requestKey, tokenIds, surprised } = body;
  if (!isUuid(campaignId) || !isUuid(requestKey)) return null;
  const fighting = lowerIds(tokenIds);
  const startled = surprised === undefined ? [] : lowerIds(surprised);
  if (!fighting || fighting.length < 1 || fighting.length > MAX_COMBATANTS) return null;
  if (!startled?.every((id) => fighting.includes(id))) return null;
  return {
    campaignId: campaignId.toLowerCase(),
    requestKey: requestKey.toLowerCase(),
    tokenIds: fighting,
    surprised: startled,
  };
}

const isTurnNumber = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_ROUND;

/** Reads the body of an end-turn request, or returns null: the turn the caller saw, which is the one they end. */
export function parseEndTurnBody(body: unknown): EndTurnBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, requestKey, round, position } = body;
  if (!isUuid(campaignId) || !isUuid(requestKey)) return null;
  if (!isTurnNumber(round) || !isTurnNumber(position)) return null;
  return {
    campaignId: campaignId.toLowerCase(),
    requestKey: requestKey.toLowerCase(),
    round,
    position,
  };
}

/** Reads the body of an end request, or returns null. */
export function parseEndBody(body: unknown): EndBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  return { campaignId: body.campaignId.toLowerCase() };
}

/** Reads the body of a request to keep a reaction or to stop keeping it, or returns null. */
export function parseHoldBody(body: unknown): HoldBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, tokenId, hold } = body;
  if (!isUuid(campaignId) || !isUuid(tokenId) || typeof hold !== 'boolean') return null;
  return { campaignId: campaignId.toLowerCase(), tokenId: tokenId.toLowerCase(), hold };
}

/**
 * Reads the body of a view request, or returns null. `viewer` is `'party'`, `'gm'` or the id of a person,
 * as for the board, and the group when it is left out.
 */
export function parseViewBody(body: unknown): ViewBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId)) return null;
  const { campaignId, viewer } = body;
  const id = campaignId.toLowerCase();
  if (viewer === undefined || viewer === 'party' || viewer === 'gm') {
    return { campaignId: id, viewer: viewer ?? 'party' };
  }
  return isUuid(viewer) ? { campaignId: id, viewer: viewer.toLowerCase() } : null;
}

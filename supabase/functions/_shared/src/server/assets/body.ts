// Generated from src/server/assets/body.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isUuid } from '../ids.ts';
import { type AssetKind, MAX_BYTES, MAX_SIDE, STORED_TYPES, type StoredType } from './rules.ts';

export const MAX_SIGN_IDS = 50;

const record = (body: unknown): Record<string, unknown> | null =>
  typeof body === 'object' && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;

export type UploadRequest = {
  kind: AssetKind;
  type: StoredType;
  bytes: number;
  width: number;
  height: number;
};

export type UploadParse =
  | { ok: true; request: UploadRequest }
  | { ok: false; error: 'invalid_request' | 'unsupported_type' | 'too_large' };

const isSide = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_SIDE;

/**
 * Reads the body of an upload request. Only the known fields are read: a key, an owner or a
 * status sent by the caller never reaches the row.
 */
export function parseUploadBody(body: unknown): UploadParse {
  const fields = record(body);
  const invalid = { ok: false, error: 'invalid_request' } as const;
  if (!fields) return invalid;
  const { kind, type, bytes, width, height } = fields;
  if (kind !== 'image' && kind !== 'portrait') return invalid;
  if (typeof type !== 'string') return invalid;
  if (!Number.isInteger(bytes) || (bytes as number) < 1) return invalid;
  if (!isSide(width) || !isSide(height)) return invalid;
  const stored = STORED_TYPES.find((allowed) => allowed === type);
  if (!stored) return { ok: false, error: 'unsupported_type' };
  if ((bytes as number) > MAX_BYTES[kind]) return { ok: false, error: 'too_large' };
  return { ok: true, request: { kind, type: stored, bytes: bytes as number, width, height } };
}

/** The id of the file to confirm, or null. */
export function parseConfirmBody(body: unknown): string | null {
  const id = record(body)?.assetId;
  return isUuid(id) ? id.toLowerCase() : null;
}

/** The distinct ids to sign, or null if there are none, too many, or one is not an id. */
export function parseSignBody(body: unknown): string[] | null {
  const ids = record(body)?.assetIds;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_SIGN_IDS) return null;
  if (!ids.every(isUuid)) return null;
  return [...new Set(ids.map((id) => id.toLowerCase()))];
}

// Generated from src/server/assets/body.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { between, fields, mapped, reader } from '../../domain/shared/schema.ts';
import { uuid } from '../body.ts';
import { type AssetKind, MAX_BYTES, MAX_SIDE, STORED_TYPES, type StoredType } from './rules.ts';

export const MAX_SIGN_IDS = 50;

/** Any field read off a body that is not an object is simply missing. */
const record = (body: unknown): Record<string, unknown> => (body ?? {}) as Record<string, unknown>;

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
  const invalid = { ok: false, error: 'invalid_request' } as const;
  const { kind, type, bytes, width, height } = record(body);
  if (kind !== 'image' && kind !== 'portrait') return invalid;
  if (typeof type !== 'string') return invalid;
  if (!Number.isInteger(bytes) || (bytes as number) < 1) return invalid;
  if (!isSide(width) || !isSide(height)) return invalid;
  const stored = STORED_TYPES.find((allowed) => allowed === type);
  if (!stored) return { ok: false, error: 'unsupported_type' };
  if ((bytes as number) > MAX_BYTES[kind]) return { ok: false, error: 'too_large' };
  return { ok: true, request: { kind, type: stored, bytes: bytes as number, width, height } };
}

export const parseConfirmBody = reader(mapped(fields({ assetId: uuid }), ({ assetId }) => assetId));

/** The distinct ids a request names, to sign or to forget. */
export const parseIdsBody = reader(
  mapped(fields({ assetIds: between(1, MAX_SIGN_IDS, uuid) }), ({ assetIds }) => [
    ...new Set(assetIds),
  ]),
);

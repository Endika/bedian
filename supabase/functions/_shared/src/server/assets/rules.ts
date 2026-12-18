// Generated from src/server/assets/rules.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type AssetKind = 'image' | 'portrait';

export type StoredType = 'image/webp' | 'image/jpeg';

/** What the browser may upload: the picture it recoded itself. */
export const STORED_TYPES: readonly StoredType[] = ['image/webp', 'image/jpeg'];

export const MAX_BYTES: Record<AssetKind, number> = { image: 600_000, portrait: 60_000 };
export const MAX_SIDE = 2560;
export const MAX_FILES = 300;
export const MAX_TOTAL_BYTES = 100_000_000;

/** A file that never got confirmed is forgotten after this long. */
export const PENDING_TTL_MS = 60 * 60 * 1000;
/** A confirmed file that nothing uses is forgotten after this long: the editor uploads before it saves. */
export const UNUSED_GRACE_MS = 24 * 60 * 60 * 1000;
export const UPLOAD_TTL_SECONDS = 300;
export const CACHE_CONTROL = 'private, max-age=3600';
/** How much of a file the confirmation reads to check what it really is. */
export const SNIFF_BYTES = 16;

const EXTENSIONS: Record<StoredType, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg' };

export const keyPrefix = (ownerId: string): string => `u/${ownerId}/`;

export const keyFor = (ownerId: string, id: string, type: StoredType): string =>
  `${keyPrefix(ownerId)}${id}.${EXTENSIONS[type]}`;

/** The type the key says the object has, since the key was made from it. */
export const typeOfKey = (key: string): StoredType =>
  key.endsWith('.jpg') ? 'image/jpeg' : 'image/webp';

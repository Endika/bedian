// Generated from src/server/assets/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AssetKind, StoredType } from './rules.ts';

/** What the server reads of a row of `public.assets`. */
export type AssetRow = {
  id: string;
  key: string;
  kind: AssetKind;
  bytes: number;
  width: number;
  height: number;
  status: 'pending' | 'ready';
};

/** What the handler decides; the database adds the status and the date. */
export type NewAsset = Omit<AssetRow, 'status'> & { owner_id: string };

export type InsertResult = { ok: true } | { ok: false; error: 'quota' | 'unavailable' };

export type AssetStore = {
  /** What the person has stored, pending files included. */
  usage(ownerId: string): Promise<{ files: number; bytes: number }>;
  insertPending(asset: NewAsset): Promise<InsertResult>;
  /** The file, only if it belongs to the person. */
  findOwned(ownerId: string, id: string): Promise<AssetRow | null>;
  markReady(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** The person's pending files created before the given moment. */
  stalePending(ownerId: string, before: Date): Promise<{ id: string; key: string }[]>;
  /** The person's ready files created before the given moment that no map, board or character uses. */
  unused(ownerId: string, before: Date): Promise<{ id: string; key: string }[]>;
  /** The ready files among `ids` that belong to the person and that no map, board or character uses. */
  unusedAmong(ownerId: string, ids: readonly string[]): Promise<{ id: string; key: string }[]>;
  /** The ready files among `ids` that the person may see. */
  visible(userId: string, ids: readonly string[]): Promise<{ id: string; key: string }[]>;
  /** Deletes the account and everything that hangs from it, the rows of the files included. */
  deleteAccount(userId: string): Promise<void>;
};

/** The variable of the configuration that a failed request points at. */
export type StorageProblem =
  'R2_ACCOUNT_ID' | 'R2_ACCESS_KEY_ID' | 'R2_SECRET_ACCESS_KEY' | 'R2_BUCKET' | 'unknown';

export type ProbeResult = { ok: true } | { ok: false; problem: StorageProblem };

export type UploadTerms = { type: StoredType; bytes: number; cacheControl: string };

export type ObjectStorage = {
  /** A URL that accepts one `PUT` of exactly these terms until it expires. */
  presignPut(key: string, terms: UploadTerms, expiresInSeconds: number, at: Date): Promise<string>;
  presignGet(key: string, signedAt: Date, expiresInSeconds: number): Promise<string>;
  /** Size and type of the object, or null if there is none. */
  head(key: string): Promise<{ bytes: number; type: string } | null>;
  /** The first `length` bytes of the object, or null if there is none. */
  readStart(key: string, length: number): Promise<Uint8Array | null>;
  remove(key: string): Promise<void>;
  removePrefix(prefix: string): Promise<void>;
  /** One real request to the bucket, to tell which part of the configuration is wrong. */
  probe(): Promise<ProbeResult>;
};

export type ServerClock = () => Date;

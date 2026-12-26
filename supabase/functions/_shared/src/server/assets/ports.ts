// Generated from src/server/assets/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AssetKind, StoredType } from './rules.ts';

export type AssetRow = {
  id: string;
  key: string;
  kind: AssetKind;
  bytes: number;
  width: number;
  height: number;
  status: 'pending' | 'ready';
};

/** The database adds the status and the date. */
export type NewAsset = Omit<AssetRow, 'status'> & { owner_id: string };

export type InsertResult = { ok: true } | { ok: false; error: 'quota' | 'unavailable' };

export type AssetStore = {
  /** Pending files included. */
  usage(ownerId: string): Promise<{ files: number; bytes: number }>;
  insertPending(asset: NewAsset): Promise<InsertResult>;
  findOwned(ownerId: string, id: string): Promise<AssetRow | null>;
  markReady(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  stalePending(ownerId: string, before: Date): Promise<{ id: string; key: string }[]>;
  /** Ready files that no map, board or character uses. */
  unused(ownerId: string, before: Date): Promise<{ id: string; key: string }[]>;
  unusedAmong(ownerId: string, ids: readonly string[]): Promise<{ id: string; key: string }[]>;
  visible(userId: string, ids: readonly string[]): Promise<{ id: string; key: string }[]>;
  deleteAccount(userId: string): Promise<void>;
};

export type StorageProblem =
  'R2_ACCOUNT_ID' | 'R2_ACCESS_KEY_ID' | 'R2_SECRET_ACCESS_KEY' | 'R2_BUCKET' | 'unknown';

export type ProbeResult = { ok: true } | { ok: false; problem: StorageProblem };

export type UploadTerms = { type: StoredType; bytes: number; cacheControl: string };

export type ObjectStorage = {
  presignPut(key: string, terms: UploadTerms, expiresInSeconds: number, at: Date): Promise<string>;
  presignGet(key: string, signedAt: Date, expiresInSeconds: number): Promise<string>;
  /** Null if there is no object. */
  head(key: string): Promise<{ bytes: number; type: string } | null>;
  /** Null if there is no object. */
  readStart(key: string, length: number): Promise<Uint8Array | null>;
  remove(key: string): Promise<void>;
  removePrefix(prefix: string): Promise<void>;
  probe(): Promise<ProbeResult>;
};

export type ServerClock = () => Date;

import type {
  AssetRow,
  AssetStore,
  InsertResult,
  ObjectStorage,
  ProbeResult,
} from '../../src/server/assets/ports';
import { MAX_FILES, MAX_TOTAL_BYTES } from '../../src/server/assets/rules';

/** The whole row, of which the server only reads some columns. */
type StoredAsset = AssetRow & { owner_id: string; created_at: string };

export type FakeAssetStore = AssetStore & {
  rows: StoredAsset[];
  calls: string[];
  /** The ids that a map, a board or a character uses. */
  used: Set<string>;
  /** What `insertPending` answers instead of storing, once. */
  failNextInsert?: InsertResult;
  seed(row: Partial<StoredAsset> & { id: string; owner_id: string }): StoredAsset;
};

/**
 * An in-memory store with the semantics of the `assets` table: the status starts pending and the
 * quotas of the insert trigger refuse the row.
 */
export function createFakeAssetStore(createdAt = '2026-12-21T10:00:00.000Z'): FakeAssetStore {
  const rows: StoredAsset[] = [];
  const calls: string[] = [];
  const store: FakeAssetStore = {
    rows,
    calls,
    used: new Set(),
    seed(partial) {
      const row: StoredAsset = {
        key: `u/${partial.owner_id}/${partial.id}.webp`,
        kind: 'image',
        bytes: 1000,
        width: 10,
        height: 10,
        status: 'ready',
        created_at: createdAt,
        ...partial,
      };
      rows.push(row);
      return row;
    },
    async usage(ownerId) {
      const mine = rows.filter((row) => row.owner_id === ownerId);
      return { files: mine.length, bytes: mine.reduce((total, row) => total + row.bytes, 0) };
    },
    async insertPending(asset) {
      calls.push(`insert:${asset.id}`);
      if (store.failNextInsert) {
        const failure = store.failNextInsert;
        delete store.failNextInsert;
        return failure;
      }
      const mine = rows.filter((row) => row.owner_id === asset.owner_id);
      const used = mine.reduce((total, row) => total + row.bytes, 0);
      if (mine.length >= MAX_FILES || used + asset.bytes > MAX_TOTAL_BYTES) {
        return { ok: false, error: 'quota' };
      }
      rows.push({ ...asset, status: 'pending', created_at: createdAt });
      return { ok: true };
    },
    async findOwned(ownerId, id) {
      return rows.find((row) => row.id === id && row.owner_id === ownerId) ?? null;
    },
    async markReady(id) {
      calls.push(`ready:${id}`);
      const row = rows.find((candidate) => candidate.id === id);
      if (row) row.status = 'ready';
    },
    async remove(id) {
      calls.push(`remove:${id}`);
      const at = rows.findIndex((row) => row.id === id);
      if (at >= 0) rows.splice(at, 1);
    },
    async stalePending(ownerId, before) {
      calls.push(`stale:${before.toISOString()}`);
      return rows.filter(
        (row) =>
          row.owner_id === ownerId &&
          row.status === 'pending' &&
          Date.parse(row.created_at) < before.getTime(),
      );
    },
    async unused(ownerId, before) {
      calls.push(`unused:${before.toISOString()}`);
      return rows
        .filter(
          (row) =>
            row.owner_id === ownerId &&
            row.status === 'ready' &&
            Date.parse(row.created_at) < before.getTime() &&
            !store.used.has(row.id),
        )
        .map((row) => ({ id: row.id, key: row.key }));
    },
    async unusedAmong(ownerId, ids) {
      calls.push(`unusedAmong:${ids.join(',')}`);
      return rows
        .filter(
          (row) =>
            ids.includes(row.id) &&
            row.owner_id === ownerId &&
            row.status === 'ready' &&
            !store.used.has(row.id),
        )
        .map((row) => ({ id: row.id, key: row.key }));
    },
    async visible(userId, ids) {
      return rows
        .filter((row) => ids.includes(row.id) && row.status === 'ready' && row.owner_id === userId)
        .map((row) => ({ id: row.id, key: row.key }));
    },
    async deleteAccount(userId) {
      calls.push(`deleteAccount:${userId}`);
      for (let at = rows.length - 1; at >= 0; at -= 1) {
        if (rows[at]?.owner_id === userId) rows.splice(at, 1);
      }
    },
  };
  return store;
}

export type FakeObjectStorage = ObjectStorage & {
  objects: Map<string, { bytes: Uint8Array; type: string }>;
  calls: string[];
  presigned: { method: string; key: string; at: string; seconds: number; extra?: unknown }[];
  /** Puts an object as if the browser had uploaded it. */
  put(key: string, bytes: Uint8Array, type: string): void;
  probeResult: ProbeResult;
};

export function createFakeObjectStorage(): FakeObjectStorage {
  const objects = new Map<string, { bytes: Uint8Array; type: string }>();
  const calls: string[] = [];
  const presigned: FakeObjectStorage['presigned'] = [];
  return {
    objects,
    calls,
    presigned,
    probeResult: { ok: true },
    put: (key, bytes, type) => void objects.set(key, { bytes, type }),
    async presignPut(key, terms, seconds, at) {
      presigned.push({ method: 'PUT', key, at: at.toISOString(), seconds, extra: terms });
      return `https://r2.test/${key}?put&at=${at.toISOString()}&s=${seconds}`;
    },
    async presignGet(key, at, seconds) {
      presigned.push({ method: 'GET', key, at: at.toISOString(), seconds });
      return `https://r2.test/${key}?get&at=${at.toISOString()}&s=${seconds}`;
    },
    async head(key) {
      calls.push(`head:${key}`);
      const found = objects.get(key);
      return found ? { bytes: found.bytes.length, type: found.type } : null;
    },
    async readStart(key, length) {
      calls.push(`read:${key}:${length}`);
      return objects.get(key)?.bytes.subarray(0, length) ?? null;
    },
    async remove(key) {
      calls.push(`delete:${key}`);
      objects.delete(key);
    },
    async removePrefix(prefix) {
      calls.push(`deletePrefix:${prefix}`);
      for (const key of [...objects.keys()]) if (key.startsWith(prefix)) objects.delete(key);
    },
    async probe() {
      calls.push('probe');
      return this.probeResult;
    },
  };
}

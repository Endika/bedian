import { assertGridMap } from '../../../domain/board/assertGridMap';
import type { GridMap } from '../../../domain/board/GridMap';
import { GridMapError } from '../../../domain/board/GridMapError';
import { browserStorage } from '../../shared/storage';
import type { MapRepository, MapStoreError } from '../MapRepository';
import { fromRecord, isMapName, type MapRecord, toColumns } from '../mapCodec';
import { DRAFT_KEPT_MESSAGE, mapErrorMessage } from '../messages';

/** What the editor keeps between visits: the map and the version of the stored map it started from. */
export type MapDraftRecord = { name: string; map: GridMap; baseUpdatedAt: string };

export type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type LocalStorageLike = Pick<Storage, 'getItem' | 'removeItem' | 'key' | 'length'>;

const DRAFT_KEY_PREFIX = 'bedian.mapDraft.v1';

const ownerPrefix = (ownerId: string): string => `${DRAFT_KEY_PREFIX}.${ownerId}.`;

export const draftKey = (ownerId: string, mapId: string): string =>
  `${ownerPrefix(ownerId)}${mapId}`;

type Envelope = {
  mapId: string;
  ownerId: string;
  name: string;
  baseUpdatedAt: string;
  columns: Pick<MapRecord, 'schemaVersion' | 'data' | 'backgroundAssetId'>;
};

// An array passes here and fails every check of the fields that follows.
const isObject = (value: unknown): value is Record<string, unknown> => value instanceof Object;

/**
 * The local draft of each map of one person, in the storage of the browser, in the same data as the
 * store keeps. What cannot be read back as a map (corrupt, from another person or map, from another
 * version) is ignored as if it were not there, and a storage that refuses is not a reason to crash.
 */
export type DraftStore = {
  load(mapId: string): MapDraftRecord | null;
  /** Whether the draft was kept: false when the browser refused it or has no storage. */
  save(mapId: string, draft: MapDraftRecord): boolean;
  clear(mapId: string): void;
};

export function createDraftStore(storage: DraftStorage | null, ownerId: string): DraftStore {
  const attempt = <T>(action: (target: DraftStorage) => T, fallback: T): T => {
    // Stryker disable next-line ConditionalExpression: equivalent, a null storage throws below and the catch gives the same fallback
    if (storage === null) return fallback;
    try {
      return action(storage);
    } catch {
      return fallback;
    }
  };

  return {
    load(mapId) {
      const text = attempt((target) => target.getItem(draftKey(ownerId, mapId)), null);
      // Stryker disable next-line ConditionalExpression: equivalent, JSON.parse(null) is null, which isObject refuses just the same
      if (text === null) return null;
      let envelope: unknown;
      try {
        envelope = JSON.parse(text);
      } catch {
        // Text that is not JSON leaves no envelope, which isObject refuses below.
      }
      if (!isObject(envelope) || envelope.mapId !== mapId || envelope.ownerId !== ownerId) {
        return null;
      }
      const { name, baseUpdatedAt, columns } = envelope;
      if (
        typeof name !== 'string' ||
        !isMapName(name) ||
        typeof baseUpdatedAt !== 'string' ||
        !isObject(columns)
      ) {
        return null;
      }
      const stored = fromRecord({
        id: mapId,
        name,
        schemaVersion: columns.schemaVersion as number,
        data: columns.data,
        backgroundAssetId: columns.backgroundAssetId as string | null,
        updatedAt: baseUpdatedAt,
      });
      return stored ? { name, map: stored.map, baseUpdatedAt } : null;
    },

    save(mapId, draft) {
      const envelope: Envelope = {
        mapId,
        ownerId,
        name: draft.name,
        baseUpdatedAt: draft.baseUpdatedAt,
        columns: toColumns(draft.map),
      };
      return attempt((target) => {
        target.setItem(draftKey(ownerId, mapId), JSON.stringify(envelope));
        return true;
      }, false);
    },

    clear(mapId) {
      attempt((target) => target.removeItem(draftKey(ownerId, mapId)), undefined);
    },
  };
}

/** Removes every local draft of one person: what must not stay on a browser they have left. */
export function clearLocalData(
  userId: string,
  storage: LocalStorageLike | null = browserStorage(),
): void {
  // Stryker disable next-line ConditionalExpression: equivalent, a null storage throws below and the catch swallows it
  if (storage === null) return;
  try {
    const prefix = ownerPrefix(userId);
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    for (const key of keys) {
      if (key?.startsWith(prefix)) storage.removeItem(key);
    }
  } catch {
    // A storage that refuses has nothing that can be cleared from here.
  }
}

export type SaveOutcome =
  | { ok: true; updatedAt: string }
  | { ok: false; error: MapStoreError | 'invalid'; message: string };

/**
 * Saves the draft as a new version of the stored map `draft.baseUpdatedAt`. The map is checked first;
 * with no connection the draft stays where it is and the message says so.
 */
export async function saveMap(
  maps: MapRepository,
  mapId: string,
  draft: MapDraftRecord,
): Promise<SaveOutcome> {
  try {
    assertGridMap(draft.map);
  } catch (error) {
    if (error instanceof GridMapError) {
      return { ok: false, error: 'invalid', message: mapErrorMessage('invalid') };
    }
    throw error;
  }
  const result = await maps.update(
    { id: mapId, name: draft.name, map: draft.map },
    draft.baseUpdatedAt,
  );
  return result.ok ? { ok: true, updatedAt: result.value.updatedAt } : failure(result.error);
}

/**
 * Saves the draft over whatever the stored map is now, after reading its current version and name:
 * for the person who chose their version over the one that changed elsewhere.
 */
export async function overwriteMap(
  maps: MapRepository,
  mapId: string,
  draft: MapDraftRecord,
): Promise<SaveOutcome> {
  const current = await maps.get(mapId);
  if (!current.ok) return failure(current.error);
  if (current.value === null) return failure('not_found');
  return saveMap(maps, mapId, {
    name: current.value.name,
    map: draft.map,
    baseUpdatedAt: current.value.updatedAt,
  });
}

function failure(error: MapStoreError): SaveOutcome {
  const message = error === 'network' ? DRAFT_KEPT_MESSAGE : mapErrorMessage(error);
  return { ok: false, error, message };
}

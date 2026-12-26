import { assertGridMap } from '../../../domain/board/assertGridMap';
import type { GridMap } from '../../../domain/board/GridMap';
import { GridMapError } from '../../../domain/board/GridMapError';
import { isObject } from '../../../domain/shared/schema';
import { dossierDraftPrefix } from '../../campaign/dossier/dossierDraftStore';
import { chatDraftPrefix } from '../../gamelog/chatDraft';
import {
  type DraftStorage,
  guarded,
  type PrefixedStorage,
  removeWithPrefixes,
} from '../../shared/draftStorage';
import { browserStorage } from '../../shared/storage';
import type { MapRepository, MapStoreError } from '../MapRepository';
import { fromRecord, isMapName, type MapRecord, toColumns } from '../mapCodec';
import { DRAFT_KEPT_MESSAGE, mapErrorMessage } from '../messages';

export const NEVER_SAVED = '';

export type MapDraftRecord = { name: string; map: GridMap; baseUpdatedAt: string };

export type { DraftStorage };
export type LocalStorageLike = PrefixedStorage;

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

/**
 * What cannot be read back (corrupt, another person, map or version) is ignored, and a storage that
 * refuses must not crash.
 */
export type DraftStore = {
  load(mapId: string): MapDraftRecord | null;
  save(mapId: string, draft: MapDraftRecord): boolean;
  clear(mapId: string): void;
};

export function createDraftStore(storage: DraftStorage | null, ownerId: string): DraftStore {
  const attempt = guarded(storage);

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

/** What must not stay on a browser the person has left. */
export function clearLocalData(
  userId: string,
  storage: LocalStorageLike | null = browserStorage(),
): void {
  removeWithPrefixes(storage, [
    ownerPrefix(userId),
    dossierDraftPrefix(userId),
    chatDraftPrefix(userId),
  ]);
}

export type SaveOutcome =
  | { ok: true; updatedAt: string }
  | { ok: false; error: MapStoreError | 'invalid'; message: string };

/** With no connection the draft stays where it is. */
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
  const stored = { id: mapId, name: draft.name, map: draft.map };
  const result =
    draft.baseUpdatedAt === NEVER_SAVED
      ? await maps.create(stored)
      : await maps.update(stored, draft.baseUpdatedAt);
  return result.ok ? { ok: true, updatedAt: result.value.updatedAt } : failure(result.error);
}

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

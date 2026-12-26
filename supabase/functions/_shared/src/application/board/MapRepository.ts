// Generated from src/application/board/MapRepository.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GridMap } from '../../domain/board/GridMap.ts';

/** Per person; the database enforces the same figure. */
export const MAP_LIMIT = 100;
export const MAP_NAME_MAX_LENGTH = 80;

export type MapStoreError =
  'not_found' | 'conflict' | 'too_many' | 'invalid' | 'network' | 'unknown';

export type MapStoreResult<T> = { ok: true; value: T } | { ok: false; error: MapStoreError };

export type MapSummary = {
  id: string;
  name: string;
  width: number;
  height: number;
  updatedAt: string;
};

/** An unreadable record is listed by id, never dropped silently. */
export type MapListing = {
  maps: readonly MapSummary[];
  unreadableIds: readonly string[];
};

/** `total` counts unreadable maps too, as the limit does. */
export type MapOutline = { maps: readonly MapSummary[]; total: number };

/** Unreadable ones included, as the limit does. */
export const mapTotal = ({ maps, unreadableIds }: MapListing): number =>
  maps.length + unreadableIds.length;

export type MapDraft = { id: string; name: string; map: GridMap };

/** The stored version: a change must name the one it started from. */
export type StoredMap = MapDraft & { updatedAt: string };

/** Data unread: the export must not drop what cannot be read. */
export type ExportedMap = {
  id: string;
  name: string;
  schemaVersion: number;
  backgroundAssetId: string | null;
  createdAt: string;
  updatedAt: string;
  data: unknown;
};

export type SavedMap = { updatedAt: string };

/** Someone else's map answers the same as a missing one. */
export type MapRepository = {
  list(): Promise<MapStoreResult<MapListing>>;
  /** No map data, so pickers do not read every map in full. */
  outline(): Promise<MapStoreResult<MapOutline>>;
  exportAll(): Promise<MapStoreResult<readonly ExportedMap[]>>;
  /** Null when there is no such map for this person. */
  get(id: string): Promise<MapStoreResult<StoredMap | null>>;
  create(draft: MapDraft): Promise<MapStoreResult<SavedMap>>;
  /** Conflict when the stored version is not `expectedUpdatedAt`. */
  update(draft: MapDraft, expectedUpdatedAt: string): Promise<MapStoreResult<SavedMap>>;
  delete(id: string): Promise<MapStoreResult<null>>;
};

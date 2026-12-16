// Generated from src/application/board/MapRepository.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GridMap } from '../../domain/board/GridMap.ts';

/** At most this many maps per person; the database enforces the same figure. */
export const MAP_LIMIT = 100;
export const MAP_NAME_MAX_LENGTH = 80;

export type MapStoreError =
  | 'not_found'
  | 'conflict'
  | 'too_many'
  | 'invalid'
  | 'network'
  | 'unknown';

export type MapStoreResult<T> = { ok: true; value: T } | { ok: false; error: MapStoreError };

export type MapSummary = {
  id: string;
  name: string;
  width: number;
  height: number;
  updatedAt: string;
};

/** What the person owns. A record that cannot be read any more is listed by id, never dropped silently. */
export type MapListing = {
  maps: readonly MapSummary[];
  unreadableIds: readonly string[];
};

/**
 * The maps of the person without their data: what a picker needs, read cheaply. `total` counts every
 * map, the ones whose size cannot be read included, because that is what the limit counts.
 */
export type MapOutline = { maps: readonly MapSummary[]; total: number };

/** How many maps the person has, the ones that cannot be read included: what the limit counts. */
export const mapTotal = ({ maps, unreadableIds }: MapListing): number =>
  maps.length + unreadableIds.length;

/** A map as the person names and edits it; the name has its own column, the rest is the map. */
export type MapDraft = { id: string; name: string; map: GridMap };

/** `updatedAt` is the version of the stored map: a change must name the one it started from. */
export type StoredMap = MapDraft & { updatedAt: string };

/** A stored map as it is, with its data unread: for the export of the person's data, which must not drop what cannot be read. */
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

/**
 * The personal map library of the signed in person. What belongs to someone else is invisible:
 * asking for it gives the same answer as asking for something that does not exist.
 */
export type MapRepository = {
  list(): Promise<MapStoreResult<MapListing>>;
  /** The name and size of each map, with none of the data: for pickers, which must not read every map in full. */
  outline(): Promise<MapStoreResult<MapOutline>>;
  /** Every map of the person, raw, the unreadable ones included. */
  exportAll(): Promise<MapStoreResult<readonly ExportedMap[]>>;
  /** Null when there is no such map for this person. */
  get(id: string): Promise<MapStoreResult<StoredMap | null>>;
  create(draft: MapDraft): Promise<MapStoreResult<SavedMap>>;
  /** Conflict when the stored map is no longer the version `expectedUpdatedAt`. */
  update(draft: MapDraft, expectedUpdatedAt: string): Promise<MapStoreResult<SavedMap>>;
  delete(id: string): Promise<MapStoreResult<null>>;
};

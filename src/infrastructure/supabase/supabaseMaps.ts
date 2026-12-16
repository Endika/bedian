import type {
  MapOutline,
  MapRepository,
  MapStoreError,
  MapSummary,
} from '../../application/board/MapRepository';
import {
  fromRecord,
  isMapId,
  isMapName,
  type MapRecord,
  summarize,
  toValidColumns,
} from '../../application/board/mapCodec';
import { sameJson } from '../../application/character/characterDto';
import { attempt as attemptOf, type Failure, failure as failureOf, mapMapError } from './errors';

export type MapRow = {
  id: string;
  name: string;
  schema_version: number;
  data: unknown;
  background_asset_id: string | null;
  created_at: string;
  updated_at: string;
};

/** A map without its data: the size is read out of the json by the database. */
export type OutlineRow = {
  id: string;
  name: string;
  updated_at: string;
  width: unknown;
  height: unknown;
};

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

type MapValues = {
  name: string;
  schema_version: number;
  data: unknown;
  background_asset_id: string | null;
};

const COLUMNS = 'id, name, schema_version, data, background_asset_id, created_at, updated_at';
const OUTLINE_COLUMNS = 'id, name, updated_at, width:data->width, height:data->height';

export type SupabaseMapsApi = {
  from(table: 'maps'): {
    select(columns: typeof OUTLINE_COLUMNS): {
      order(column: 'updated_at', options: { ascending: false }): Reply<OutlineRow[]>;
    };
    select(columns: typeof COLUMNS): {
      order(column: 'updated_at', options: { ascending: false }): Reply<MapRow[]>;
      eq(column: 'id', value: string): { maybeSingle(): Reply<MapRow> };
    };
    insert(values: MapValues & { id: string }): {
      select(columns: 'updated_at'): { single(): Reply<{ updated_at: string }> };
    };
    update(values: MapValues): {
      eq(
        column: 'id',
        value: string,
      ): {
        eq(
          column: 'updated_at',
          value: string,
        ): { select(columns: 'updated_at'): Reply<{ updated_at: string }[]> };
      };
    };
    delete(): {
      eq(column: 'id', value: string): { select(columns: 'id'): Reply<{ id: string }[]> };
    };
  };
};

type RowResult = { ok: true; row: MapRow | null } | Failure<MapStoreError>;
type RowsResult = { ok: true; rows: MapRow[] } | Failure<MapStoreError>;

const NOT_FOUND = { ok: false, error: 'not_found' } as const;
const CONFLICT = { ok: false, error: 'conflict' } as const;
const INVALID = { ok: false, error: 'invalid' } as const;

const failure = (error: unknown) => failureOf(error, mapMapError);
const attempt = <T>(run: () => Promise<T>) => attemptOf(run, mapMapError);

const isSide = (value: unknown): value is number => Number.isInteger(value);

const toOutline = (rows: readonly OutlineRow[]): MapOutline => ({
  maps: rows.flatMap((row) =>
    isSide(row.width) && isSide(row.height)
      ? [
          {
            id: row.id,
            name: row.name,
            width: row.width,
            height: row.height,
            updatedAt: row.updated_at,
          },
        ]
      : [],
  ),
  total: rows.length,
});

const toRecord = (row: MapRow): MapRecord => ({
  id: row.id,
  name: row.name,
  schemaVersion: row.schema_version,
  data: row.data,
  backgroundAssetId: row.background_asset_id,
  updatedAt: row.updated_at,
});

export function createSupabaseMaps(api: SupabaseMapsApi): MapRepository {
  const table = () => api.from('maps');

  const findRow = async (id: string): Promise<RowResult> => {
    const { data, error } = await table().select(COLUMNS).eq('id', id).maybeSingle();
    return error ? failure(error) : { ok: true, row: data };
  };

  const latestFirst = async (): Promise<RowsResult> => {
    const { data, error } = await table().select(COLUMNS).order('updated_at', { ascending: false });
    return error || !data ? failure(error) : { ok: true, rows: data };
  };

  return {
    exportAll: () =>
      attempt(async () => {
        const found = await latestFirst();
        if (!found.ok) return found;
        return {
          ok: true,
          value: found.rows.map((row) => ({
            id: row.id,
            name: row.name,
            schemaVersion: row.schema_version,
            backgroundAssetId: row.background_asset_id,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            data: row.data,
          })),
        };
      }),

    list: () =>
      attempt(async () => {
        const found = await latestFirst();
        if (!found.ok) return found;
        const maps: MapSummary[] = [];
        const unreadableIds: string[] = [];
        for (const row of found.rows) {
          const stored = fromRecord(toRecord(row));
          if (stored) maps.push(summarize(stored));
          else unreadableIds.push(row.id);
        }
        return { ok: true, value: { maps, unreadableIds } };
      }),

    outline: () =>
      attempt(async () => {
        const { data, error } = await table()
          .select(OUTLINE_COLUMNS)
          .order('updated_at', { ascending: false });
        return error || !data ? failure(error) : { ok: true, value: toOutline(data) };
      }),

    get: (id) =>
      attempt(async () => {
        if (!isMapId(id)) return { ok: true, value: null };
        const found = await findRow(id);
        if (!found.ok) return found;
        if (found.row === null) return { ok: true, value: null };
        const stored = fromRecord(toRecord(found.row));
        return stored ? { ok: true, value: stored } : INVALID;
      }),

    create: ({ id, name, map }) =>
      attempt(async () => {
        const columns = isMapId(id) && isMapName(name) ? toValidColumns(map) : null;
        if (!columns) return INVALID;
        const { data, error } = await table()
          .insert({
            id,
            name,
            schema_version: columns.schemaVersion,
            data: columns.data,
            background_asset_id: columns.backgroundAssetId,
          })
          .select('updated_at')
          .single();
        if (!error && data) return { ok: true, value: { updatedAt: data.updated_at } };
        if (mapMapError(error) !== 'conflict') return failure(error);
        const found = await findRow(id);
        if (!found.ok) return found;
        const { row } = found;
        const same =
          row !== null &&
          row.name === name &&
          row.schema_version === columns.schemaVersion &&
          row.background_asset_id === columns.backgroundAssetId &&
          sameJson(row.data, columns.data);
        return same ? { ok: true, value: { updatedAt: row.updated_at } } : CONFLICT;
      }),

    update: ({ id, name, map }, expectedUpdatedAt) =>
      attempt(async () => {
        if (!isMapId(id)) return NOT_FOUND;
        const columns = isMapName(name) ? toValidColumns(map) : null;
        if (!columns) return INVALID;
        const { data, error } = await table()
          .update({
            name,
            schema_version: columns.schemaVersion,
            data: columns.data,
            background_asset_id: columns.backgroundAssetId,
          })
          .eq('id', id)
          .eq('updated_at', expectedUpdatedAt)
          .select('updated_at');
        if (error || !data) return failure(error);
        const [saved] = data;
        if (saved) return { ok: true, value: { updatedAt: saved.updated_at } };
        const found = await findRow(id);
        if (!found.ok) return found;
        return found.row === null ? NOT_FOUND : CONFLICT;
      }),

    delete: (id) =>
      attempt(async () => {
        if (!isMapId(id)) return NOT_FOUND;
        const { data, error } = await table().delete().eq('id', id).select('id');
        if (error || !data) return failure(error);
        return data.length === 0 ? NOT_FOUND : { ok: true, value: null };
      }),
  };
}

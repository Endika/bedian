// Generated from src/infrastructure/supabase/serverMapLibrary.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { fromRecord } from '../../application/board/mapCodec.ts';
import type { MapLibrary } from '../../server/board/ports.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

export type LibraryMapRow = {
  id: string;
  name: string;
  schema_version: number;
  data: unknown;
  background_asset_id: string | null;
  updated_at: string;
};

const COLUMNS = 'id, name, schema_version, data, background_asset_id, updated_at';

/**
 * The slice of a service-role Supabase client that reads the map libraries. It bypasses row level
 * security, so the owner must be named in every query, as `createServerMapLibrary` does.
 */
export type ServerMapApi = {
  from(table: 'maps'): {
    select(columns: typeof COLUMNS): {
      eq(
        column: 'id',
        value: string,
      ): {
        eq(column: 'owner_id', value: string): { maybeSingle(): Reply<LibraryMapRow> };
      };
    };
  };
};

export function createServerMapLibrary(api: ServerMapApi): MapLibrary {
  return {
    async load(ownerId, mapId) {
      const { data: row, error } = await api
        .from('maps')
        .select(COLUMNS)
        .eq('id', mapId)
        .eq('owner_id', ownerId)
        .maybeSingle();
      if (error) throw new Error('map lookup failed');
      if (!row) return null;
      const stored = fromRecord({
        id: row.id,
        name: row.name,
        schemaVersion: row.schema_version,
        data: row.data,
        backgroundAssetId: row.background_asset_id,
        updatedAt: row.updated_at,
      });
      return stored && { name: stored.name, map: stored.map };
    },
  };
}

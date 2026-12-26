// Generated from src/infrastructure/supabase/characterSheet.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { fromRecord } from '../../application/character/characterDto.ts';
import type { Character } from '../../domain/character/Character.ts';

export const SHEET_COLUMNS = 'id, profile_id, schema_version, data, updated_at';

export type SheetRow = {
  id: string;
  profile_id: string;
  schema_version: number;
  data: unknown;
  updated_at: string;
};

/** Null when it cannot be read. */
export function sheetCharacter(row: SheetRow): Character | null {
  return (
    fromRecord({
      id: row.id,
      profileId: row.profile_id,
      schemaVersion: row.schema_version,
      data: row.data,
      updatedAt: row.updated_at,
    })?.character ?? null
  );
}

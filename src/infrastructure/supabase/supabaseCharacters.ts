import type {
  CharacterRepository,
  CharacterStoreError,
  CharacterSummary,
} from '../../application/character/CharacterRepository';
import {
  type CharacterRecord,
  fromRecord,
  isCharacterId,
  sameJson,
  summarize,
  toValidColumns,
} from '../../application/character/characterDto';
import {
  attempt as attemptOf,
  type Failure,
  failure as failureOf,
  mapCharacterError,
  mapPortraitError,
} from './errors';

export type CharacterRow = {
  id: string;
  profile_id: string;
  schema_version: number;
  data: unknown;
  created_at: string;
  updated_at: string;
  portrait_asset_id: string | null;
};

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

type PartyRow = Omit<CharacterRow, 'created_at' | 'portrait_asset_id'>;

export type SupabaseCharactersApi = {
  /** The characters cast at the tables the person runs: the function answers nothing for any other. */
  rpc(fn: 'party_character', args: { p_character_id: string }): Reply<PartyRow[]>;
  /** The portrait of a character for its owner and the game master of its table; null for anyone else. */
  rpc(fn: 'character_portrait', args: { p_character: string }): Reply<string | null>;
  rpc(
    fn: 'set_character_portrait',
    args: { p_character: string; p_asset: string | null },
  ): Reply<null>;
  from(table: 'characters'): {
    select(columns: typeof COLUMNS): {
      order(column: 'updated_at', options: { ascending: false }): Reply<CharacterRow[]>;
      eq(column: 'id', value: string): { maybeSingle(): Reply<CharacterRow> };
    };
    insert(values: { id: string; profile_id: string; schema_version: number; data: unknown }): {
      select(columns: 'updated_at'): { single(): Reply<{ updated_at: string }> };
    };
    update(values: { schema_version: number; data: unknown }): {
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

const COLUMNS = 'id, profile_id, schema_version, data, created_at, updated_at, portrait_asset_id';

type RowResult = { ok: true; row: CharacterRow | null } | Failure<CharacterStoreError>;

const NOT_FOUND = { ok: false, error: 'not_found' } as const;
type RowsResult = { ok: true; rows: CharacterRow[] } | Failure<CharacterStoreError>;

const CONFLICT = { ok: false, error: 'conflict' } as const;
const INVALID = { ok: false, error: 'invalid' } as const;

const failure = (error: unknown) => failureOf(error, mapCharacterError);
const attempt = <T>(run: () => Promise<T>) => attemptOf(run, mapCharacterError);

const toRecordOf = (row: PartyRow): CharacterRecord => ({
  id: row.id,
  profileId: row.profile_id,
  schemaVersion: row.schema_version,
  data: row.data,
  updatedAt: row.updated_at,
});

export function createSupabaseCharacters(api: SupabaseCharactersApi): CharacterRepository {
  const table = () => api.from('characters');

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
            profileId: row.profile_id,
            schemaVersion: row.schema_version,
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
        const data = found.rows;
        const characters: CharacterSummary[] = [];
        const unreadableIds: string[] = [];
        for (const row of data) {
          const stored = fromRecord(toRecordOf(row));
          if (stored) characters.push(summarize(stored, row.portrait_asset_id));
          else unreadableIds.push(row.id);
        }
        return { ok: true, value: { characters, unreadableIds } };
      }),

    get: (id) =>
      attempt(async () => {
        if (!isCharacterId(id)) return { ok: true, value: null };
        const found = await findRow(id);
        if (!found.ok) return found;
        if (found.row === null) return { ok: true, value: null };
        const stored = fromRecord(toRecordOf(found.row));
        return stored ? { ok: true, value: stored } : INVALID;
      }),

    getInParty: (id) =>
      attempt(async () => {
        if (!isCharacterId(id)) return { ok: true, value: null };
        const { data, error } = await api.rpc('party_character', { p_character_id: id });
        if (error || !data) return failure(error);
        const [row] = data;
        if (row === undefined) return { ok: true, value: null };
        const stored = fromRecord(toRecordOf(row));
        return stored ? { ok: true, value: stored } : INVALID;
      }),

    portrait: (id) =>
      attempt(async () => {
        if (!isCharacterId(id)) return { ok: true, value: null };
        const { data, error } = await api.rpc('character_portrait', { p_character: id });
        return error ? failureOf(error, mapPortraitError) : { ok: true, value: data ?? null };
      }),

    setPortrait: (id, assetId) =>
      attempt(async () => {
        if (!isCharacterId(id)) return NOT_FOUND;
        const { error } = await api.rpc('set_character_portrait', {
          p_character: id,
          p_asset: assetId,
        });
        if (!error) return { ok: true, value: null };
        return failureOf(error, mapPortraitError);
      }),

    create: (character, profileId) =>
      attempt(async () => {
        const columns = isCharacterId(character.id) ? toValidColumns(character) : null;
        if (!columns) return INVALID;
        const { data, error } = await table()
          .insert({
            id: columns.id,
            profile_id: profileId,
            schema_version: columns.schemaVersion,
            data: columns.data,
          })
          .select('updated_at')
          .single();
        if (!error && data) return { ok: true, value: { updatedAt: data.updated_at } };
        if (mapCharacterError(error) !== 'conflict') return failure(error);
        const found = await findRow(columns.id);
        if (!found.ok) return found;
        const { row } = found;
        const same =
          row !== null &&
          row.profile_id === profileId &&
          row.schema_version === columns.schemaVersion &&
          sameJson(row.data, columns.data);
        return same ? { ok: true, value: { updatedAt: row.updated_at } } : CONFLICT;
      }),

    update: (character, expectedUpdatedAt) =>
      attempt(async () => {
        if (!isCharacterId(character.id)) return NOT_FOUND;
        const columns = toValidColumns(character);
        if (!columns) return INVALID;
        const { data, error } = await table()
          .update({ schema_version: columns.schemaVersion, data: columns.data })
          .eq('id', columns.id)
          .eq('updated_at', expectedUpdatedAt)
          .select('updated_at');
        if (error || !data) return failure(error);
        const [saved] = data;
        if (saved) return { ok: true, value: { updatedAt: saved.updated_at } };
        const found = await findRow(columns.id);
        if (!found.ok) return found;
        return found.row === null ? NOT_FOUND : CONFLICT;
      }),

    delete: (id) =>
      attempt(async () => {
        if (!isCharacterId(id)) return NOT_FOUND;
        const { data, error } = await table().delete().eq('id', id).select('id');
        if (error || !data) return failure(error);
        return data.length === 0 ? NOT_FOUND : { ok: true, value: null };
      }),
  };
}

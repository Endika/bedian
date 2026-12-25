import {
  CHARACTER_LIMIT,
  type CharacterRepository,
  type CharacterStoreError,
  type CharacterSummary,
} from '../../src/application/character/CharacterRepository';
import {
  fromRecord,
  isCharacterId,
  sameJson,
  summarize,
  toValidColumns,
} from '../../src/application/character/characterDto';

type Row = {
  ownerId: string;
  portrait?: string;
  profileId: string;
  schemaVersion: number;
  data: unknown;
  createdAt: string;
  updatedAt: string;
};

type FakeCharactersOptions = { limit?: number; failWith?: CharacterStoreError };

export type FakeCharacterStore = {
  /** The repository as one person sees it: the rows of the others are invisible. */
  as(userId: string): CharacterRepository;
  /** Overwrites what is stored, as an old or damaged record would be. */
  overwrite(id: string, data: unknown, schemaVersion?: number): void;
  ownerOf(id: string): string | undefined;
  profileOf(id: string): string | undefined;
  /** The name on a sheet, whoever owns it: what the database function that lists casts reads. */
  nameOf(id: string): string;
  /** The hit points left on a sheet, whoever owns it, and the database function that sets them. */
  hitPointsOf(id: string): number | undefined;
  setHitPoints(id: string, current: number): void;
  /** The ids of the sheets a person owns, oldest first. */
  idsOf(userId: string): string[];
  calls: string[];
};

const PROFILE_ID = /^[a-z0-9][a-z0-9.-]{0,63}$/;
const DATA_LIMIT_BYTES = 262144;

/** The check constraints of the table; the size is measured on the JSON, a little under what jsonb text weighs. */
const fitsTable = (profileId: string, data: unknown): boolean =>
  PROFILE_ID.test(profileId) &&
  new TextEncoder().encode(JSON.stringify(data)).length < DATA_LIMIT_BYTES;

const FIRST_TICK = Date.parse('2026-12-12T10:00:00.000Z');

/**
 * An in-memory store with the semantics of the table behind the Supabase adapter: rows are private to
 * their owner, each owner has a limit, ids are unique, and `updatedAt` moves on every change.
 */
export function createFakeCharacterStore(options: FakeCharactersOptions = {}): FakeCharacterStore {
  const limit = options.limit ?? CHARACTER_LIMIT;
  const failure = options.failWith ? ({ ok: false, error: options.failWith } as const) : null;
  const rows = new Map<string, Row>();
  const calls: string[] = [];
  let tick = 0;
  const now = () => new Date(FIRST_TICK + 1000 * tick++).toISOString();
  const json = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

  return {
    calls,
    ownerOf: (id) => rows.get(id)?.ownerId,
    profileOf: (id) => rows.get(id)?.profileId,
    nameOf(id) {
      const row = rows.get(id);
      return (row && fromRecord({ id, ...row })?.character.name) || '';
    },
    hitPointsOf(id) {
      const row = rows.get(id);
      return row && fromRecord({ id, ...row })?.character.hitPoints.current;
    },
    setHitPoints(id, current) {
      const row = rows.get(id) as Row;
      const data = row.data as { hitPoints: object };
      rows.set(id, { ...row, data: { ...data, hitPoints: { ...data.hitPoints, current } } });
    },
    idsOf: (userId) => [...rows].filter(([, row]) => row.ownerId === userId).map(([id]) => id),

    overwrite(id, data, schemaVersion) {
      const row = rows.get(id) as Row;
      rows.set(id, { ...row, data, schemaVersion: schemaVersion ?? row.schemaVersion });
    },

    as(userId) {
      const own = (id: string): Row | undefined => {
        const row = rows.get(id);
        return row?.ownerId === userId ? row : undefined;
      };
      const record = (id: string, row: Row) => ({ id, ...row });
      return {
        async list() {
          calls.push(`list:${userId}`);
          if (failure) return failure;
          const characters: CharacterSummary[] = [];
          const unreadableIds: string[] = [];
          const mine = [...rows].filter(([, row]) => row.ownerId === userId);
          for (const [id, row] of mine.sort(([, a], [, b]) =>
            b.updatedAt.localeCompare(a.updatedAt),
          )) {
            const stored = fromRecord(record(id, row));
            if (stored) characters.push(summarize(stored, row.portrait ?? null));
            else unreadableIds.push(id);
          }
          return { ok: true, value: { characters, unreadableIds } };
        },

        async exportAll() {
          calls.push(`exportAll:${userId}`);
          if (failure) return failure;
          const mine = [...rows].filter(([, row]) => row.ownerId === userId);
          return {
            ok: true,
            value: mine
              .sort(([, a], [, b]) => b.updatedAt.localeCompare(a.updatedAt))
              .map(([id, { ownerId: _owner, ...row }]) => ({ id, ...row })),
          };
        },

        async get(id) {
          calls.push(`get:${userId}:${id}`);
          if (failure) return failure;
          const row = isCharacterId(id) ? own(id) : undefined;
          if (!row) return { ok: true, value: null };
          const stored = fromRecord(record(id, row));
          return stored ? { ok: true, value: stored } : { ok: false, error: 'invalid' };
        },

        async getInParty(id) {
          calls.push(`getInParty:${userId}:${id}`);
          if (failure) return failure;
          const row = isCharacterId(id) ? rows.get(id) : undefined;
          if (!row) return { ok: true, value: null };
          const stored = fromRecord(record(id, row));
          return stored ? { ok: true, value: stored } : { ok: false, error: 'invalid' };
        },

        async portrait(id) {
          calls.push(`portrait:${userId}:${id}`);
          if (failure) return failure;
          return { ok: true, value: (isCharacterId(id) && rows.get(id)?.portrait) || null };
        },

        async setPortrait(id, assetId) {
          calls.push(`setPortrait:${userId}:${id}:${assetId}`);
          if (failure) return failure;
          const row = isCharacterId(id) ? rows.get(id) : undefined;
          if (!row) return { ok: false, error: 'not_found' };
          const { portrait: _gone, ...rest } = row;
          rows.set(id, assetId === null ? rest : { ...rest, portrait: assetId });
          return { ok: true, value: null };
        },

        async create(character, profileId) {
          calls.push(`create:${userId}:${character.id}`);
          if (failure) return failure;
          const columns = isCharacterId(character.id) ? toValidColumns(character) : null;
          if (!columns) return { ok: false, error: 'invalid' };
          const owned = [...rows.values()].filter((row) => row.ownerId === userId).length;
          if (!rows.has(character.id) && owned >= limit) return { ok: false, error: 'too_many' };
          if (!fitsTable(profileId, columns.data)) return { ok: false, error: 'invalid' };
          const existing = own(character.id);
          if (rows.has(character.id)) {
            const same =
              existing !== undefined &&
              existing.profileId === profileId &&
              sameJson(existing.data, columns.data);
            return same
              ? { ok: true, value: { updatedAt: existing.updatedAt } }
              : { ok: false, error: 'conflict' };
          }
          const updatedAt = now();
          rows.set(character.id, {
            ownerId: userId,
            profileId,
            schemaVersion: columns.schemaVersion,
            data: json(columns.data),
            createdAt: updatedAt,
            updatedAt,
          });
          return { ok: true, value: { updatedAt } };
        },

        async update(character, expectedUpdatedAt) {
          calls.push(`update:${userId}:${character.id}`);
          if (failure) return failure;
          if (!isCharacterId(character.id)) return { ok: false, error: 'not_found' };
          const columns = toValidColumns(character);
          if (!columns) return { ok: false, error: 'invalid' };
          const row = own(character.id);
          if (!row) return { ok: false, error: 'not_found' };
          if (row.updatedAt !== expectedUpdatedAt) return { ok: false, error: 'conflict' };
          if (!fitsTable(row.profileId, columns.data)) return { ok: false, error: 'invalid' };
          const updatedAt = now();
          rows.set(character.id, {
            ...row,
            schemaVersion: columns.schemaVersion,
            data: json(columns.data),
            updatedAt,
          });
          return { ok: true, value: { updatedAt } };
        },

        async delete(id) {
          calls.push(`delete:${userId}:${id}`);
          if (failure) return failure;
          if (!isCharacterId(id) || !own(id)) return { ok: false, error: 'not_found' };
          rows.delete(id);
          return { ok: true, value: null };
        },
      };
    },
  };
}

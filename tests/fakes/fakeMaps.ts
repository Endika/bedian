import {
  MAP_LIMIT,
  type MapRepository,
  type MapStoreError,
  type MapSummary,
} from '../../src/application/board/MapRepository';
import {
  fromRecord,
  isMapId,
  isMapName,
  summarize,
  toValidColumns,
} from '../../src/application/board/mapCodec';
import { sameJson } from '../../src/application/character/characterDto';

type Row = {
  ownerId: string;
  name: string;
  schemaVersion: number;
  data: unknown;
  backgroundAssetId: string | null;
  createdAt: string;
  updatedAt: string;
};

type FakeMapsOptions = { limit?: number; failWith?: MapStoreError };

export type FakeMapStore = {
  /** The repository as one person sees it: the rows of the others are invisible. */
  as(userId: string): MapRepository;
  /** Overwrites what is stored, as an old or damaged record would be. */
  overwrite(id: string, data: unknown, schemaVersion?: number): void;
  ownerOf(id: string): string | undefined;
  calls: string[];
};

export const DATA_LIMIT_BYTES = 65536;

const encoder = new TextEncoder();

/** The text of a jsonb value as Postgres prints it: a space after every colon and comma. */
export function jsonbText(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(jsonbText).join(', ')}]`;
  if (typeof value === 'object' && value !== null) {
    const members = Object.entries(value).map(
      ([key, item]) => `${JSON.stringify(key)}: ${jsonbText(item)}`,
    );
    return `{${members.join(', ')}}`;
  }
  return JSON.stringify(value);
}

/** The check constraints of the table, with the size measured on the text jsonb prints. */
const fitsTable = (data: unknown): boolean =>
  encoder.encode(jsonbText(data)).length <= DATA_LIMIT_BYTES;

const FIRST_TICK = Date.parse('2026-12-14T10:00:00.000Z');

/**
 * An in-memory store with the semantics of the table behind the Supabase adapter: rows are private to
 * their owner, each owner has a limit, ids are unique, and `updatedAt` moves on every change.
 */
export function createFakeMapStore(options: FakeMapsOptions = {}): FakeMapStore {
  const limit = options.limit ?? MAP_LIMIT;
  const failure = options.failWith ? ({ ok: false, error: options.failWith } as const) : null;
  const rows = new Map<string, Row>();
  const calls: string[] = [];
  let tick = 0;
  const now = () => new Date(FIRST_TICK + 1000 * tick++).toISOString();
  const json = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

  return {
    calls,
    ownerOf: (id) => rows.get(id)?.ownerId,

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
      const mine = () =>
        [...rows]
          .filter(([, row]) => row.ownerId === userId)
          .sort(([, a], [, b]) => b.updatedAt.localeCompare(a.updatedAt));
      return {
        async list() {
          calls.push(`list:${userId}`);
          if (failure) return failure;
          const maps: MapSummary[] = [];
          const unreadableIds: string[] = [];
          for (const [id, row] of mine()) {
            const stored = fromRecord(record(id, row));
            if (stored) maps.push(summarize(stored));
            else unreadableIds.push(id);
          }
          return { ok: true, value: { maps, unreadableIds } };
        },

        async outline() {
          calls.push(`outline:${userId}`);
          if (failure) return failure;
          const rowsOfMine = mine();
          const maps: MapSummary[] = [];
          for (const [id, row] of rowsOfMine) {
            const stored = fromRecord(record(id, row));
            if (stored) maps.push(summarize(stored));
          }
          return { ok: true, value: { maps, total: rowsOfMine.length } };
        },

        async exportAll() {
          calls.push(`exportAll:${userId}`);
          if (failure) return failure;
          return {
            ok: true,
            value: mine().map(([id, { ownerId: _owner, ...row }]) => ({ id, ...row })),
          };
        },

        async get(id) {
          calls.push(`get:${userId}:${id}`);
          if (failure) return failure;
          const row = isMapId(id) ? own(id) : undefined;
          if (!row) return { ok: true, value: null };
          const stored = fromRecord(record(id, row));
          return stored ? { ok: true, value: stored } : { ok: false, error: 'invalid' };
        },

        async create({ id, name, map }) {
          calls.push(`create:${userId}:${id}`);
          if (failure) return failure;
          const columns = isMapId(id) && isMapName(name) ? toValidColumns(map) : null;
          if (!columns) return { ok: false, error: 'invalid' };
          const existing = own(id);
          if (!existing && mine().length >= limit) return { ok: false, error: 'too_many' };
          if (!fitsTable(columns.data)) return { ok: false, error: 'invalid' };
          if (rows.has(id)) {
            const same =
              existing !== undefined &&
              existing.name === name &&
              existing.backgroundAssetId === columns.backgroundAssetId &&
              sameJson(existing.data, columns.data);
            return same
              ? { ok: true, value: { updatedAt: existing.updatedAt } }
              : { ok: false, error: 'conflict' };
          }
          const updatedAt = now();
          rows.set(id, {
            ownerId: userId,
            name,
            schemaVersion: columns.schemaVersion,
            data: json(columns.data),
            backgroundAssetId: columns.backgroundAssetId,
            createdAt: updatedAt,
            updatedAt,
          });
          return { ok: true, value: { updatedAt } };
        },

        async update({ id, name, map }, expectedUpdatedAt) {
          calls.push(`update:${userId}:${id}`);
          if (failure) return failure;
          if (!isMapId(id)) return { ok: false, error: 'not_found' };
          const columns = isMapName(name) ? toValidColumns(map) : null;
          if (!columns) return { ok: false, error: 'invalid' };
          const row = own(id);
          if (!row) return { ok: false, error: 'not_found' };
          if (row.updatedAt !== expectedUpdatedAt) return { ok: false, error: 'conflict' };
          if (!fitsTable(columns.data)) return { ok: false, error: 'invalid' };
          const updatedAt = now();
          rows.set(id, {
            ...row,
            name,
            schemaVersion: columns.schemaVersion,
            data: json(columns.data),
            backgroundAssetId: columns.backgroundAssetId,
            updatedAt,
          });
          return { ok: true, value: { updatedAt } };
        },

        async delete(id) {
          calls.push(`delete:${userId}:${id}`);
          if (failure) return failure;
          if (!isMapId(id) || !own(id)) return { ok: false, error: 'not_found' };
          rows.delete(id);
          return { ok: true, value: null };
        },
      };
    },
  };
}

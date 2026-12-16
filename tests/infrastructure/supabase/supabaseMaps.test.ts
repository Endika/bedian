import { describe, expect, test } from 'vitest';
import { packMap } from '../../../src/application/board/mapCodec';
import { createSupabaseMaps } from '../../../src/infrastructure/supabase/supabaseMaps';
import { ASSET_ID, simpleMap } from '../../domain/board/mapFixtures';
import { createFakeMapsApi } from '../../fakes/fakeSupabaseApis';

const ID = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const THIRD = '33333333-3333-4333-8333-333333333333';
const reversed = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(reversed)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .reverse()
            .map(([key, item]) => [key, reversed(item)]),
        )
      : value;
const map = simpleMap();
const data = JSON.parse(JSON.stringify(packMap(map))) as object;
const draft = { id: ID, name: 'Cripta', map };
const TIME = '2026-12-14T10:00:00.123456+00:00';
const CREATED = '2026-12-14T09:00:00.123456+00:00';
const COLUMNS = 'id, name, schema_version, data, background_asset_id, created_at, updated_at';
const row = (overrides = {}) => ({
  id: ID,
  name: 'Cripta',
  schema_version: 4,
  data,
  background_asset_id: ASSET_ID,
  created_at: CREATED,
  updated_at: TIME,
  ...overrides,
});
const failed = (error: string) => ({ ok: false, error });
const maps = (replies = {}) => createSupabaseMaps(createFakeMapsApi(replies));

describe('list', () => {
  test('summarizes the rows, the latest first', async () => {
    const api = createFakeMapsApi({ rows: [row()] });
    expect(await createSupabaseMaps(api).list()).toStrictEqual({
      ok: true,
      value: {
        maps: [{ id: ID, name: 'Cripta', width: 10, height: 8, updatedAt: TIME }],
        unreadableIds: [],
      },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'list',
        args: {
          table: 'maps',
          columns: COLUMNS,
          column: 'updated_at',
          options: { ascending: false },
        },
      },
    ]);
  });

  test('names the rows it cannot read instead of dropping them', async () => {
    const listing = await maps({
      rows: [row({ id: OTHER, data: { width: 1 } }), row(), row({ id: THIRD, schema_version: 7 })],
    }).list();
    expect(listing.ok && listing.value.maps.map(({ id }) => id)).toStrictEqual([ID]);
    expect(listing.ok && listing.value.unreadableIds).toStrictEqual([OTHER, THIRD]);
  });

  test('an empty list is a list', async () => {
    expect(await maps({ rows: [] }).list()).toStrictEqual({
      ok: true,
      value: { maps: [], unreadableIds: [] },
    });
  });

  test('maps errors, missing data and thrown failures', async () => {
    expect(await maps({ selectError: { code: '42501' } }).list()).toStrictEqual(failed('unknown'));
    expect(await maps({ rows: [row()], selectError: { code: '42501' } }).list()).toStrictEqual(
      failed('unknown'),
    );
    expect(await maps().list()).toStrictEqual(failed('unknown'));
    expect(await maps({ selectThrows: new TypeError('x') }).list()).toStrictEqual(
      failed('network'),
    );
  });
});

describe('outline', () => {
  const outlineRow = (overrides = {}) => ({
    id: ID,
    name: 'Cripta',
    updated_at: TIME,
    width: 10,
    height: 8,
    ...overrides,
  });

  test('reads only the name and the size out of the json, never the data', async () => {
    const api = createFakeMapsApi({ outlineRows: [outlineRow()] });
    expect(await createSupabaseMaps(api).outline()).toStrictEqual({
      ok: true,
      value: {
        maps: [{ id: ID, name: 'Cripta', width: 10, height: 8, updatedAt: TIME }],
        total: 1,
      },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'outline',
        args: {
          table: 'maps',
          columns: 'id, name, updated_at, width:data->width, height:data->height',
          column: 'updated_at',
          options: { ascending: false },
        },
      },
    ]);
  });

  test('counts the rows whose size cannot be read, but does not list them', async () => {
    const outline = await maps({
      outlineRows: [
        outlineRow({ id: OTHER, width: null }),
        outlineRow({ id: THIRD, height: 'tall' }),
        outlineRow({ id: ID }),
        outlineRow({ id: '44444444-4444-4444-8444-444444444444', width: 1.5 }),
        outlineRow({ id: '55555555-5555-4555-8555-555555555555', height: 1.5 }),
      ],
    }).outline();
    expect(outline.ok && outline.value.maps.map(({ id }) => id)).toStrictEqual([ID]);
    expect(outline.ok && outline.value.total).toBe(5);
  });

  test('an empty library is an empty outline', async () => {
    expect(await maps({ outlineRows: [] }).outline()).toStrictEqual({
      ok: true,
      value: { maps: [], total: 0 },
    });
  });

  test('maps errors, missing data and thrown failures', async () => {
    expect(await maps({ selectError: { code: '42501' } }).outline()).toStrictEqual(
      failed('unknown'),
    );
    expect(
      await maps({ outlineRows: [outlineRow()], selectError: { code: '42501' } }).outline(),
    ).toStrictEqual(failed('unknown'));
    expect(await maps().outline()).toStrictEqual(failed('unknown'));
    expect(await maps({ selectThrows: new TypeError('x') }).outline()).toStrictEqual(
      failed('network'),
    );
  });
});

describe('exportAll', () => {
  test('gives every row raw, the unreadable ones included', async () => {
    const api = createFakeMapsApi({
      rows: [
        row(),
        row({ id: OTHER, schema_version: 7, data: { x: 1 }, background_asset_id: null }),
      ],
    });
    expect(await createSupabaseMaps(api).exportAll()).toStrictEqual({
      ok: true,
      value: [
        {
          id: ID,
          name: 'Cripta',
          schemaVersion: 4,
          backgroundAssetId: ASSET_ID,
          createdAt: CREATED,
          updatedAt: TIME,
          data,
        },
        {
          id: OTHER,
          name: 'Cripta',
          schemaVersion: 7,
          backgroundAssetId: null,
          createdAt: CREATED,
          updatedAt: TIME,
          data: { x: 1 },
        },
      ],
    });
    expect(api.calls.map(({ method }) => method)).toStrictEqual(['list']);
  });

  test('maps errors and missing data', async () => {
    expect(await maps({ selectThrows: new TypeError('x') }).exportAll()).toStrictEqual(
      failed('network'),
    );
    expect(await maps().exportAll()).toStrictEqual(failed('unknown'));
  });
});

describe('get', () => {
  test('reads a map with its name and version', async () => {
    const api = createFakeMapsApi({ row: row() });
    expect(await createSupabaseMaps(api).get(ID)).toStrictEqual({
      ok: true,
      value: { ...draft, updatedAt: TIME },
    });
    expect(api.calls).toStrictEqual([
      { method: 'get', args: { table: 'maps', columns: COLUMNS, column: 'id', value: ID } },
    ]);
  });

  test('is null when nothing comes back, which also covers what is not theirs', async () => {
    expect(await maps({ row: null }).get(ID)).toStrictEqual({ ok: true, value: null });
  });

  test('is invalid when the data does not fit its version', async () => {
    for (const bad of [row({ data: {} }), row({ schema_version: 5 })]) {
      expect(await maps({ row: bad }).get(ID)).toStrictEqual(failed('invalid'));
    }
  });

  test('reports a refused look-up as it is', async () => {
    expect(await maps({ selectError: { code: '42501' } }).get(ID)).toStrictEqual(failed('unknown'));
  });

  test('maps errors even when a row comes back', async () => {
    expect(
      await maps({ row: row(), selectError: { message: 'TypeError: fetch failed' } }).get(ID),
    ).toStrictEqual(failed('network'));
    expect(await maps({ selectThrows: new TypeError('x') }).get(ID)).toStrictEqual(
      failed('network'),
    );
  });
});

describe('create', () => {
  test('inserts the id, the name, the version, the data and the background, never the owner', async () => {
    const api = createFakeMapsApi({ inserted: { updated_at: TIME } });
    expect(await createSupabaseMaps(api).create(draft)).toStrictEqual({
      ok: true,
      value: { updatedAt: TIME },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'insert',
        args: {
          table: 'maps',
          values: {
            id: ID,
            name: 'Cripta',
            schema_version: 4,
            data,
            background_asset_id: ASSET_ID,
          },
          columns: 'updated_at',
        },
      },
    ]);
  });

  test('sends a null background when there is none', async () => {
    const api = createFakeMapsApi({ inserted: { updated_at: TIME } });
    await createSupabaseMaps(api).create({ ...draft, map: simpleMap({ background: null }) });
    expect(api.calls[0]?.args).toMatchObject({ values: { background_asset_id: null } });
  });

  test('maps the errors of the database', async () => {
    const create = (insertError: unknown) => maps({ insertError }).create(draft);
    expect(await create({ code: '23505' })).toStrictEqual(failed('conflict'));
    expect(await create({ code: '54000' })).toStrictEqual(failed('too_many'));
    expect(await create({ code: '23514' })).toStrictEqual(failed('invalid'));
    expect(await create({ code: '42501' })).toStrictEqual(failed('unknown'));
    expect(await create(new TypeError('x'))).toStrictEqual(failed('network'));
  });

  test('is unknown when nothing comes back', async () => {
    expect(await maps().create(draft)).toStrictEqual(failed('unknown'));
  });
});

describe('update', () => {
  test('changes the row only if it is still the version expected', async () => {
    const api = createFakeMapsApi({ updated: [{ updated_at: '2026-12-14T11:00:00+00:00' }] });
    expect(await createSupabaseMaps(api).update(draft, TIME)).toStrictEqual({
      ok: true,
      value: { updatedAt: '2026-12-14T11:00:00+00:00' },
    });
    expect(api.calls).toStrictEqual([
      {
        method: 'update',
        args: {
          table: 'maps',
          values: { name: 'Cripta', schema_version: 4, data, background_asset_id: ASSET_ID },
          idColumn: 'id',
          id: ID,
          versionColumn: 'updated_at',
          version: TIME,
          columns: 'updated_at',
        },
      },
    ]);
  });

  test('is a conflict when no row matches but the map exists', async () => {
    const api = createFakeMapsApi({ updated: [], row: row() });
    expect(await createSupabaseMaps(api).update(draft, TIME)).toStrictEqual(failed('conflict'));
    expect(api.calls.map(({ method }) => method)).toStrictEqual(['update', 'get']);
  });

  test('is not found when no row matches and the map is not there for this person', async () => {
    expect(await maps({ updated: [], row: null }).update(draft, TIME)).toStrictEqual(
      failed('not_found'),
    );
  });

  test('maps errors from the update and from the look-up', async () => {
    const update = (replies: object) => maps(replies).update(draft, TIME);
    expect(await update({ updateError: { code: '23514' } })).toStrictEqual(failed('invalid'));
    expect(
      await update({ updated: [{ updated_at: TIME }], updateError: { code: '42501' } }),
    ).toStrictEqual(failed('unknown'));
    expect(await update({})).toStrictEqual(failed('unknown'));
    expect(await update({ updated: [], selectError: new TypeError('x') })).toStrictEqual(
      failed('network'),
    );
  });
});

describe('delete', () => {
  test('deletes by id', async () => {
    const api = createFakeMapsApi({ deleted: [{ id: ID }] });
    expect(await createSupabaseMaps(api).delete(ID)).toStrictEqual({ ok: true, value: null });
    expect(api.calls).toStrictEqual([
      { method: 'delete', args: { table: 'maps', column: 'id', value: ID, columns: 'id' } },
    ]);
  });

  test('is not found when nothing was deleted', async () => {
    expect(await maps({ deleted: [] }).delete(ID)).toStrictEqual(failed('not_found'));
  });

  test('maps errors, even with rows, and missing data', async () => {
    expect(
      await maps({ deleted: [{ id: ID }], deleteError: new TypeError('x') }).delete(ID),
    ).toStrictEqual(failed('network'));
    expect(await maps().delete(ID)).toStrictEqual(failed('unknown'));
  });
});

describe('what never reaches the database', () => {
  const broken = { ...draft, map: simpleMap({ width: 4 }) };
  const unnamed = { ...draft, name: '' };
  const tooLong = { ...draft, name: 'a'.repeat(81) };

  test('a map that breaks the rules or has no valid name is invalid on create and update', async () => {
    const api = createFakeMapsApi();
    const repository = createSupabaseMaps(api);
    const dirty = { ...draft, name: 'a\u0000b' };
    for (const bad of [broken, unnamed, tooLong, dirty]) {
      expect(await repository.create(bad)).toStrictEqual(failed('invalid'));
      expect(await repository.update(bad, TIME)).toStrictEqual(failed('invalid'));
    }
    expect(api.calls).toStrictEqual([]);
  });

  test('a name of 80 characters does reach it', async () => {
    const api = createFakeMapsApi({ inserted: { updated_at: TIME } });
    await createSupabaseMaps(api).create({ ...draft, name: 'a'.repeat(80) });
    expect(api.calls).toHaveLength(1);
  });

  test('a malformed id is nothing: null, not found, invalid on create', async () => {
    const api = createFakeMapsApi();
    const repository = createSupabaseMaps(api);
    const malformed = { ...draft, id: '../1; drop' };
    expect(await repository.get('not-a-uuid')).toStrictEqual({ ok: true, value: null });
    expect(await repository.update(malformed, TIME)).toStrictEqual(failed('not_found'));
    expect(await repository.delete('not-a-uuid')).toStrictEqual(failed('not_found'));
    expect(await repository.create(malformed)).toStrictEqual(failed('invalid'));
    expect(api.calls).toStrictEqual([]);
  });

  test('ids in capitals are still ids', async () => {
    const api = createFakeMapsApi({ row: null });
    await createSupabaseMaps(api).get(ID.toUpperCase());
    expect(api.calls).toHaveLength(1);
  });
});

describe('a retried create', () => {
  const conflict = { code: '23505' };

  test('is the same success when the stored map is the one being created', async () => {
    const api = createFakeMapsApi({ insertError: conflict, row: row({ data: reversed(data) }) });
    expect(await createSupabaseMaps(api).create(draft)).toStrictEqual({
      ok: true,
      value: { updatedAt: TIME },
    });
    expect(api.calls.map(({ method }) => method)).toStrictEqual(['insert', 'get']);
  });

  test('is still a conflict when the stored one differs or is not visible', async () => {
    const create = (replies: object, name = 'Cripta') =>
      maps({ insertError: conflict, ...replies }).create({ ...draft, name });
    expect(await create({ row: row({ data: { ...data, width: 11 } }) })).toStrictEqual(
      failed('conflict'),
    );
    expect(await create({ row: row({ name: 'Otra' }) })).toStrictEqual(failed('conflict'));
    expect(await create({ row: row({ schema_version: 5 }) })).toStrictEqual(failed('conflict'));
    expect(await create({ row: row({ background_asset_id: null }) })).toStrictEqual(
      failed('conflict'),
    );
    expect(await create({ row: null })).toStrictEqual(failed('conflict'));
    expect(await create({ row: row() }, 'Otra')).toStrictEqual(failed('conflict'));
  });

  test('reports a refused look-up as it is', async () => {
    expect(
      await maps({ insertError: conflict, selectError: { code: '42501' } }).create(draft),
    ).toStrictEqual(failed('unknown'));
  });

  test('reports a failing look-up', async () => {
    expect(
      await maps({ insertError: conflict, selectError: new TypeError('x') }).create(draft),
    ).toStrictEqual(failed('network'));
  });
});

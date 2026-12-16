import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/board/mapCodec';
import {
  createServerMapLibrary,
  type LibraryMapRow,
  type ServerMapApi,
} from '../../../src/infrastructure/supabase/serverMapLibrary';
import { openMap } from '../../domain/board/moveFixtures';

const MAP = 'e0000000-0000-4000-8000-000000000001';
const ASSET = 'f0000000-0000-4000-8000-000000000001';

const rowOf = (over: Partial<LibraryMapRow> = {}): LibraryMapRow => {
  const { schemaVersion, data } = toColumns(openMap(6, 5));
  return {
    id: MAP,
    name: 'Cripta',
    schema_version: schemaVersion,
    data: JSON.parse(JSON.stringify(data)),
    background_asset_id: null,
    updated_at: '2026-12-14T10:00:00.000Z',
    ...over,
  };
};

function fakeApi(reply: { data: LibraryMapRow | null; error: { code?: string } | null }) {
  const calls: unknown[][] = [];
  const query = {
    select: (...args: unknown[]) => {
      calls.push(['select', ...args]);
      return query;
    },
    eq: (...args: unknown[]) => {
      calls.push(['eq', ...args]);
      return query;
    },
    maybeSingle: async () => reply,
  };
  const api = {
    from: (table: string) => {
      calls.push(['from', table]);
      return query;
    },
  } as unknown as ServerMapApi;
  return { api, calls };
}

describe('load', () => {
  test('reads the map by its id and by its owner, both, and answers it as a map', async () => {
    const { api, calls } = fakeApi({ data: rowOf(), error: null });
    expect(await createServerMapLibrary(api).load('u1', MAP)).toStrictEqual({
      name: 'Cripta',
      map: openMap(6, 5),
    });
    expect(calls).toStrictEqual([
      ['from', 'maps'],
      ['select', 'id, name, schema_version, data, background_asset_id, updated_at'],
      ['eq', 'id', MAP],
      ['eq', 'owner_id', 'u1'],
    ]);
  });

  test('puts the background of the row on the map', async () => {
    const { api } = fakeApi({ data: rowOf({ background_asset_id: ASSET }), error: null });
    expect((await createServerMapLibrary(api).load('u1', MAP))?.map.background).toStrictEqual({
      assetId: ASSET,
    });
  });

  test('is null for a map that is not there', async () => {
    const { api } = fakeApi({ data: null, error: null });
    expect(await createServerMapLibrary(api).load('u1', MAP)).toBeNull();
  });

  test('is null for a map that cannot be read or that breaks the rules of a map', async () => {
    for (const row of [
      rowOf({ schema_version: 99 }),
      rowOf({ data: { nope: true } }),
      rowOf({ background_asset_id: 'not-an-asset' }),
    ]) {
      const { api } = fakeApi({ data: row, error: null });
      expect(await createServerMapLibrary(api).load('u1', MAP)).toBeNull();
    }
  });

  test('fails without a detail when the lookup does', async () => {
    const { api } = fakeApi({ data: rowOf(), error: { code: 'XX000' } });
    await expect(createServerMapLibrary(api).load('u1', MAP)).rejects.toThrow('map lookup failed');
  });
});

import { describe, expect, test } from 'vitest';
import {
  MAP_LIMIT,
  type MapDraft,
  type MapRepository,
} from '../../../src/application/board/MapRepository';
import { packMap, schemaVersionOf } from '../../../src/application/board/mapCodec';
import type { MapToken } from '../../../src/domain/board/GridMap';
import { simpleMap } from '../../domain/board/mapFixtures';

export type RepositoryFactory = () => { as(userId: string): MapRepository };

const ANA = 'ana';
const BEN = 'ben';

const versionOf = (result: { ok: boolean; value?: { updatedAt: string } }): string =>
  result.value?.updatedAt ?? '';

const ok = <T>(value: T) => ({ ok: true, value });
const fail = (error: string) => ({ ok: false, error });

export const draftOf = (id: string, overrides: Partial<MapDraft> = {}): MapDraft => ({
  id,
  name: 'Cripta',
  map: simpleMap(),
  ...overrides,
});

/**
 * What every `MapRepository` must do. It runs against the in-memory fake; to run it against a
 * local Supabase (`supabase start`), build a factory that signs in one client per user id with the
 * adapter from `createSupabaseApis` and pass it here.
 */
export function describeMapRepository(name: string, makeStore: RepositoryFactory): void {
  describe(`${name} as a map repository`, () => {
    const crypt = draftOf('11111111-1111-4111-8111-111111111111');
    const tower = draftOf('22222222-2222-4222-8222-222222222222', {
      name: 'Torre',
      map: simpleMap({ background: null, width: 10 }),
    });

    test('a created map comes back whole with its name and version', async () => {
      const ana = makeStore().as(ANA);
      const created = await ana.create(crypt);
      expect(created.ok).toBe(true);
      expect(await ana.get(crypt.id)).toStrictEqual(
        ok({ ...crypt, updatedAt: versionOf(created as never) }),
      );
    });

    test('an unknown id is null, not an error', async () => {
      expect(await makeStore().as(ANA).get('33333333-3333-4333-8333-333333333333')).toStrictEqual(
        ok(null),
      );
    });

    test('the list is summaries, the latest change first', async () => {
      const ana = makeStore().as(ANA);
      const first = await ana.create(crypt);
      await ana.create(tower);
      expect(
        await ana.update({ ...crypt, name: 'Renamed' }, versionOf(first as never)),
      ).toHaveProperty('ok', true);
      const listing = await ana.list();
      expect(listing.ok && listing.value.unreadableIds).toStrictEqual([]);
      expect(
        listing.ok &&
          listing.value.maps.map(({ id, name, width, height }) => ({ id, name, width, height })),
      ).toStrictEqual([
        { id: crypt.id, name: 'Renamed', width: 10, height: 8 },
        { id: tower.id, name: 'Torre', width: 10, height: 8 },
      ]);
    });

    test('the outline lists the name and size of each map and counts them, only the own ones', async () => {
      const store = makeStore();
      const ana = store.as(ANA);
      await ana.create(crypt);
      await ana.create(tower);
      await store.as(BEN).create({ ...crypt, id: '33333333-3333-4333-8333-333333333333' });
      const outline = await ana.outline();
      expect(outline.ok && outline.value.total).toBe(2);
      expect(
        outline.ok &&
          outline.value.maps.map(({ id, name, width, height }) => ({ id, name, width, height })),
      ).toStrictEqual([
        { id: tower.id, name: 'Torre', width: 10, height: 8 },
        { id: crypt.id, name: 'Cripta', width: 10, height: 8 },
      ]);
      expect(await makeStore().as(ANA).outline()).toStrictEqual(ok({ maps: [], total: 0 }));
    });

    test('the export is raw, whole and only the own maps', async () => {
      const store = makeStore();
      const ana = store.as(ANA);
      const created = await ana.create(crypt);
      await store.as(BEN).create(tower);
      expect(await ana.exportAll()).toStrictEqual(
        ok([
          {
            id: crypt.id,
            name: 'Cripta',
            schemaVersion: schemaVersionOf(crypt.map),
            backgroundAssetId: crypt.map.background?.assetId,
            createdAt: versionOf(created as never),
            updatedAt: versionOf(created as never),
            data: JSON.parse(JSON.stringify(packMap(crypt.map))),
          },
        ]),
      );
    });

    test('the export keeps the creation time through updates', async () => {
      const ana = makeStore().as(ANA);
      const created = await ana.create(crypt);
      const updated = await ana.update({ ...crypt, name: 'Otra' }, versionOf(created as never));
      const exported = await ana.exportAll();
      expect(exported.ok && exported.value[0]?.createdAt).toBe(versionOf(created as never));
      expect(exported.ok && exported.value[0]?.updatedAt).toBe(versionOf(updated as never));
    });

    test('an empty library lists nothing', async () => {
      expect(await makeStore().as(ANA).list()).toStrictEqual(ok({ maps: [], unreadableIds: [] }));
    });

    test('an update needs the version it started from', async () => {
      const ana = makeStore().as(ANA);
      const created = await ana.create(crypt);
      const v1 = versionOf(created as never);
      const second = await ana.update({ ...crypt, name: 'Dos' }, v1);
      const v2 = versionOf(second as never);
      expect(v2).not.toBe(v1);
      expect(await ana.update({ ...crypt, name: 'Tres' }, v1)).toStrictEqual(fail('conflict'));
      const stored = await ana.get(crypt.id);
      expect(stored.ok && stored.value?.name).toBe('Dos');
      expect(await ana.update({ ...crypt, name: 'Tres' }, v2)).toHaveProperty('ok', true);
    });

    test('an update changes the map, the name and the background', async () => {
      const ana = makeStore().as(ANA);
      const created = await ana.create(crypt);
      const changed = {
        ...crypt,
        name: 'Nueva',
        map: simpleMap({ background: null, cellFeet: 5, height: 8 }),
      };
      const updated = await ana.update(changed, versionOf(created as never));
      expect(await ana.get(crypt.id)).toStrictEqual(
        ok({ ...changed, updatedAt: versionOf(updated as never) }),
      );
    });

    test('updating what does not exist is not found', async () => {
      expect(await makeStore().as(ANA).update(crypt, 'any')).toStrictEqual(fail('not_found'));
    });

    test('a deleted map is gone and cannot be deleted twice', async () => {
      const ana = makeStore().as(ANA);
      await ana.create(crypt);
      expect(await ana.delete(crypt.id)).toStrictEqual(ok(null));
      expect(await ana.get(crypt.id)).toStrictEqual(ok(null));
      expect(await ana.delete(crypt.id)).toStrictEqual(fail('not_found'));
    });

    test('a retried create of the same map succeeds with the same version', async () => {
      const ana = makeStore().as(ANA);
      const first = await ana.create(crypt);
      expect(await ana.create(crypt)).toStrictEqual(first);
    });

    test('the same id cannot be created again with other contents', async () => {
      const ana = makeStore().as(ANA);
      await ana.create(crypt);
      expect(await ana.create({ ...crypt, name: 'Other' })).toStrictEqual(fail('conflict'));
      expect(await ana.create({ ...crypt, map: simpleMap({ background: null }) })).toStrictEqual(
        fail('conflict'),
      );
      expect(
        await ana.create({
          ...crypt,
          map: simpleMap({ grid: { cellPx: 71, offsetX: 0, offsetY: 0 } }),
        }),
      ).toStrictEqual(fail('conflict'));
    });

    test('a retried create succeeds with a full library, a new map does not', async () => {
      const ana = makeStore().as(ANA);
      const idOf = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
      const results = [];
      for (let n = 1; n <= MAP_LIMIT; n++) results.push(await ana.create(draftOf(idOf(n))));
      expect(results.every(({ ok }) => ok)).toBe(true);
      expect(await ana.create(draftOf(idOf(1)))).toStrictEqual(results[0]);
      expect(await ana.create(draftOf(idOf(1), { name: 'Otra' }))).toStrictEqual(fail('conflict'));
      expect(await ana.create(draftOf(idOf(MAP_LIMIT + 1)))).toStrictEqual(fail('too_many'));
    });

    test('what is not a map or has no valid name is refused on create and on update', async () => {
      const ana = makeStore().as(ANA);
      const created = await ana.create(crypt);
      const version = versionOf(created as never);
      for (const bad of [
        { ...crypt, name: '' },
        { ...crypt, name: 'a'.repeat(81) },
        { ...crypt, name: 'a\u0000b' },
        { ...crypt, name: '   ' },
        { ...crypt, name: 'a\ud800' },
        {
          ...crypt,
          map: simpleMap({
            tokens: [{ ...(simpleMap().tokens[0] as MapToken), label: 'a\u0000' }],
          }),
        },
        { ...crypt, map: simpleMap({ width: 4 }) },
        { ...crypt, map: simpleMap({ cellFeet: 10 }) },
        { ...crypt, map: simpleMap({ background: { assetId: 'x' } }) },
      ]) {
        expect(await ana.create({ ...bad, id: tower.id })).toStrictEqual(fail('invalid'));
        expect(await ana.update(bad, version)).toStrictEqual(fail('invalid'));
      }
      const stored = await ana.get(crypt.id);
      expect(stored.ok && stored.value?.updatedAt).toBe(version);
    });

    test('a name of 80 characters is kept', async () => {
      const ana = makeStore().as(ANA);
      const long = { ...crypt, name: 'ñ'.repeat(80) };
      expect(await ana.create(long)).toHaveProperty('ok', true);
      const stored = await ana.get(crypt.id);
      expect(stored.ok && stored.value?.name).toBe('ñ'.repeat(80));
    });

    test('a malformed id is null, not found, or invalid on create', async () => {
      const ana = makeStore().as(ANA);
      const malformed = { ...crypt, id: 'not-a-uuid' };
      expect(await ana.get('not-a-uuid')).toStrictEqual(ok(null));
      expect(await ana.update(malformed, 'v')).toStrictEqual(fail('not_found'));
      expect(await ana.delete('not-a-uuid')).toStrictEqual(fail('not_found'));
      expect(await ana.create(malformed)).toStrictEqual(fail('invalid'));
    });

    describe('somebody else', () => {
      test('cannot see, change or delete the map, and learns nothing about it', async () => {
        const store = makeStore();
        const created = await store.as(ANA).create(crypt);
        const version = versionOf(created as never);
        const ben = store.as(BEN);
        expect(await ben.get(crypt.id)).toStrictEqual(ok(null));
        expect(await ben.list()).toStrictEqual(ok({ maps: [], unreadableIds: [] }));
        expect(await ben.update({ ...crypt, name: 'Stolen' }, version)).toStrictEqual(
          fail('not_found'),
        );
        expect(await ben.delete(crypt.id)).toStrictEqual(fail('not_found'));
        const stored = await store.as(ANA).get(crypt.id);
        expect(stored.ok && stored.value?.name).toBe('Cripta');
      });

      test('cannot take over the id of a map that exists', async () => {
        const store = makeStore();
        await store.as(ANA).create(crypt);
        expect(await store.as(BEN).create(crypt)).toStrictEqual(fail('conflict'));
      });
    });
  });
}

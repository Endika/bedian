import { describe, expect, test } from 'vitest';
import { MAP_LIMIT } from '../../../src/application/board/MapRepository';
import { packMap } from '../../../src/application/board/mapCodec';
import { emptyEdges } from '../../../src/domain/board/edges';
import type { GridMap, Zone } from '../../../src/domain/board/GridMap';
import { simpleMap } from '../../domain/board/mapFixtures';
import { createFakeMapStore, DATA_LIMIT_BYTES, jsonbText } from '../../fakes/fakeMaps';
import { describeMapRepository, draftOf } from './MapRepository.contract';

describeMapRepository('the in-memory fake', () => createFakeMapStore());

const draft = (n: number) => draftOf(`00000000-0000-4000-8000-${String(n).padStart(12, '0')}`);

describe('the limit per person', () => {
  test('is 100', () => {
    expect(MAP_LIMIT).toBe(100);
  });

  test('refuses the map past the limit but only for that person', async () => {
    const store = createFakeMapStore({ limit: 2 });
    const ana = store.as('ana');
    expect(await ana.create(draft(1))).toHaveProperty('ok', true);
    expect(await ana.create(draft(2))).toHaveProperty('ok', true);
    expect(await ana.create(draft(3))).toStrictEqual({ ok: false, error: 'too_many' });
    expect(await store.as('ben').create(draft(3))).toHaveProperty('ok', true);
  });

  test('frees a place when a map is deleted', async () => {
    const store = createFakeMapStore({ limit: 1 });
    const ana = store.as('ana');
    await ana.create(draft(1));
    await ana.delete(draft(1).id);
    expect(await ana.create(draft(2))).toHaveProperty('ok', true);
  });

  test('is 100 by default: the 100th is accepted and the 101st is not', async () => {
    const ana = createFakeMapStore().as('ana');
    for (let n = 1; n <= MAP_LIMIT; n++) {
      expect(await ana.create(draft(n))).toHaveProperty('ok', true);
    }
    expect(await ana.create(draft(0))).toStrictEqual({ ok: false, error: 'too_many' });
  });
});

describe('a record that cannot be read', () => {
  test('is an invalid map when asked for and listed by id, not dropped', async () => {
    const store = createFakeMapStore();
    const ana = store.as('ana');
    await ana.create(draft(1));
    await ana.create(draft(2));
    store.overwrite(draft(1).id, { width: 5 });
    expect(await ana.get(draft(1).id)).toStrictEqual({ ok: false, error: 'invalid' });
    const listing = await ana.list();
    expect(listing.ok && listing.value.unreadableIds).toStrictEqual([draft(1).id]);
    expect(listing.ok && listing.value.maps.map(({ id }) => id)).toStrictEqual([draft(2).id]);
  });

  test('is exported raw instead of dropped', async () => {
    const store = createFakeMapStore();
    const ana = store.as('ana');
    await ana.create(draft(1));
    store.overwrite(draft(1).id, { width: 5 }, 9);
    const exported = await ana.exportAll();
    expect(
      exported.ok && exported.value.map(({ schemaVersion, data }) => [schemaVersion, data]),
    ).toStrictEqual([[9, { width: 5 }]]);
  });

  test('can still be deleted', async () => {
    const store = createFakeMapStore();
    const ana = store.as('ana');
    await ana.create(draft(1));
    store.overwrite(draft(1).id, {}, 99);
    expect(await ana.delete(draft(1).id)).toStrictEqual({ ok: true, value: null });
  });
});

describe('a failing store', () => {
  test('answers every call with the error', async () => {
    const ana = createFakeMapStore({ failWith: 'network' }).as('ana');
    const failed = { ok: false, error: 'network' };
    expect(await ana.list()).toStrictEqual(failed);
    expect(await ana.get(draft(1).id)).toStrictEqual(failed);
    expect(await ana.create(draft(1))).toStrictEqual(failed);
    expect(await ana.update(draft(1), 'v')).toStrictEqual(failed);
    expect(await ana.delete(draft(1).id)).toStrictEqual(failed);
    expect(await ana.exportAll()).toStrictEqual(failed);
    expect(await ana.outline()).toStrictEqual(failed);
  });
});

test('the outline counts a map that cannot be read and does not list it', async () => {
  const store = createFakeMapStore();
  const ana = store.as('ana');
  await ana.create(draft(1));
  await ana.create(draft(2));
  store.overwrite(draft(1).id, { width: 1 });
  const outline = await ana.outline();
  expect(outline.ok && outline.value.maps.map(({ id }) => id)).toStrictEqual([draft(2).id]);
  expect(outline.ok && outline.value.total).toBe(2);
});

test('the store records the owner and the calls', async () => {
  const store = createFakeMapStore();
  await store.as('ana').create(draft(1));
  expect(store.ownerOf(draft(1).id)).toBe('ana');
  expect(store.ownerOf(draft(9).id)).toBeUndefined();
  expect(store.calls).toStrictEqual([`create:ana:${draft(1).id}`]);
});

describe('the order of the checks of the table', () => {
  test('the check constraints come before the duplicate id', async () => {
    const ana = createFakeMapStore().as('ana');
    await ana.create(draft(1));
    expect(await ana.create({ ...draft(1), name: '' })).toStrictEqual({
      ok: false,
      error: 'invalid',
    });
  });
});

describe('the size of the data', () => {
  test('is measured as jsonb prints it', () => {
    expect(jsonbText({ a: [1, 'x', null, true], b: {} })).toBe(
      '{"a": [1, "x", null, true], "b": {}}',
    );
    expect(jsonbText([])).toBe('[]');
    expect(DATA_LIMIT_BYTES).toBe(65536);
  });

  const sizeOf = (map: GridMap) =>
    new TextEncoder().encode(jsonbText(JSON.parse(JSON.stringify(packMap(map))))).length;

  const everyCell = Array.from({ length: 3600 }, (_, cell) => cell);
  const zone = (id: string, cells: number[], name = 'z'): Zone => ({
    id,
    kind: 'area',
    name,
    dc: null,
    skillId: null,
    cells,
  });

  /** A 60 by 60 map whose data is exactly `target` bytes: whole zones, then cells, then the length of a name. */
  const mapOfSize = (target: number): GridMap => {
    const base = simpleMap({ lights: [], tokens: [], zones: [], background: null });
    const empty = emptyEdges(60, 60);
    const big: GridMap = {
      ...base,
      width: 60,
      height: 60,
      edges: empty,
      terrain: Array.from({ length: 3600 }, () => 'normal' as const),
      diagonals: Array.from({ length: 3600 }, () => 'none' as const),
      floor: Array.from({ length: 3600 }, () => null),
    };
    const zones: Zone[] = [];
    while (sizeOf({ ...big, zones: [...zones, zone('w', everyCell)] }) < target - 100) {
      zones.push(zone(`w${zones.length}`, everyCell));
    }
    const fits = (cells: number) =>
      sizeOf({ ...big, zones: [...zones, zone('f', everyCell.slice(0, cells))] }) <= target - 70;
    let [low, high] = [1, 3600];
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (fits(middle)) low = middle;
      else high = middle - 1;
    }
    const cells = low;
    const filler = (name: string): GridMap => ({
      ...big,
      zones: [...zones, zone('f', everyCell.slice(0, cells), name)],
    });
    const shortest = sizeOf(filler('z'));
    return filler('z'.repeat(1 + target - shortest));
  };

  test('64 KB exactly is accepted and one byte more is refused', async () => {
    const exact = mapOfSize(DATA_LIMIT_BYTES);
    const over = mapOfSize(DATA_LIMIT_BYTES + 1);
    expect(sizeOf(exact)).toBe(DATA_LIMIT_BYTES);
    expect(sizeOf(over)).toBe(DATA_LIMIT_BYTES + 1);
    const ana = createFakeMapStore().as('ana');
    expect(await ana.create(draftOf(draft(1).id, { map: exact }))).toHaveProperty('ok', true);
    expect(await ana.create(draftOf(draft(2).id, { map: over }))).toStrictEqual({
      ok: false,
      error: 'invalid',
    });
  });

  test('a map that grows past the limit is refused on update', async () => {
    const ana = createFakeMapStore().as('ana');
    const created = await ana.create(draft(1));
    const version = created.ok ? created.value.updatedAt : '';
    expect(
      await ana.update(draftOf(draft(1).id, { map: mapOfSize(DATA_LIMIT_BYTES + 1) }), version),
    ).toStrictEqual({
      ok: false,
      error: 'invalid',
    });
    expect(
      await ana.update(draftOf(draft(1).id, { map: mapOfSize(DATA_LIMIT_BYTES) }), version),
    ).toHaveProperty('ok', true);
  });
});

import { describe, expect, test } from 'vitest';
import {
  createDraftStore,
  type DraftStorage,
} from '../../../../src/application/board/editor/draftStore';
import { fromRecord, toColumns } from '../../../../src/application/board/mapCodec';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import { createFakeMapStore } from '../../../fakes/fakeMaps';
import { exampleMap } from './exampleMap';

const ID = '11111111-1111-4111-8111-111111111111';

const memoryStorage = (): DraftStorage => {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
};

describe('the example map: a trap, a secret door, 3 lights and 5 enemies', () => {
  test('has what it promises and is a valid map', () => {
    const map = exampleMap();
    expect(() => assertGridMap(map)).not.toThrow();
    expect(map.zones.filter((zone) => zone.kind === 'trap')).toHaveLength(1);
    expect(map.zones.find((zone) => zone.kind === 'trap')).toMatchObject({
      dc: 14,
      skillId: 'perception',
    });
    expect(map.edges.vertical.filter((edge) => edge.kind === 'secretDoor')).toHaveLength(1);
    expect(map.lights).toHaveLength(3);
    expect(map.tokens).toHaveLength(5);
    expect(map.tokens.every((token) => token.side === 'foe')).toBe(true);
    expect(map.tokens.filter((token) => token.hidden)).toHaveLength(1);
    expect(map.tokens.map((token) => token.size).sort()).toEqual([1, 1, 1, 2, 3]);
  });

  test('is saved and reopened identical through the fake repository', async () => {
    const maps = createFakeMapStore().as('ana');
    const map = exampleMap();
    expect((await maps.create({ id: ID, name: 'Cripta', map })).ok).toBe(true);
    const reopened = await maps.get(ID);
    expect(reopened.ok && reopened.value?.map).toStrictEqual(map);
  });

  test('survives an update and a second reopening', async () => {
    const maps = createFakeMapStore().as('ana');
    const created = await maps.create({ id: ID, name: 'Cripta', map: exampleMap() });
    if (!created.ok) throw new Error('create failed');
    const saved = await maps.update(
      { id: ID, name: 'Cripta', map: exampleMap() },
      created.value.updatedAt,
    );
    expect(saved.ok).toBe(true);
    const reopened = await maps.get(ID);
    expect(reopened.ok && reopened.value?.map).toStrictEqual(exampleMap());
  });

  test('goes through the codec and JSON unchanged', () => {
    const map = exampleMap();
    const columns = toColumns(map);
    const wire = JSON.parse(JSON.stringify(columns.data)) as unknown;
    const read = fromRecord({
      id: ID,
      name: 'Cripta',
      schemaVersion: columns.schemaVersion,
      data: wire,
      backgroundAssetId: null,
      updatedAt: '2026-12-14T10:00:00.000Z',
    });
    expect(read?.map).toStrictEqual(map);
  });

  test('goes through the local draft unchanged', () => {
    const drafts = createDraftStore(memoryStorage(), 'ana');
    const map = exampleMap();
    expect(drafts.save(ID, { name: 'Cripta', map, baseUpdatedAt: 'v1' })).toBe(true);
    expect(drafts.load(ID)).toStrictEqual({ name: 'Cripta', map, baseUpdatedAt: 'v1' });
  });
});

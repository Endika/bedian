import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import {
  createDraftStore,
  type DraftStorage,
} from '../../../../src/application/board/editor/draftStore';
import {
  copyName,
  createMap,
  duplicateMap,
  renameMap,
  saveDraftAsNewMap,
} from '../../../../src/application/board/editor/libraryActions';
import { MAP_NAME_MAX_LENGTH } from '../../../../src/application/board/MapRepository';
import { createFakeMapStore } from '../../../fakes/fakeMaps';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

describe('copyName', () => {
  test('adds the suffix and stays within the limit', () => {
    expect(copyName('Cripta')).toBe('Cripta (copia)');
    const long = 'x'.repeat(MAP_NAME_MAX_LENGTH);
    expect([...copyName(long)]).toHaveLength(MAP_NAME_MAX_LENGTH);
    expect(copyName(long).endsWith(' (copia)')).toBe(true);
    const exact = 'y'.repeat(MAP_NAME_MAX_LENGTH - 8);
    expect(copyName(exact)).toBe(`${exact} (copia)`);
    const emoji = '🐉'.repeat(MAP_NAME_MAX_LENGTH);
    expect([...copyName(emoji)]).toHaveLength(MAP_NAME_MAX_LENGTH);
  });
});

function memoryDrafts() {
  const items = new Map<string, string>();
  const storage: DraftStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
  return createDraftStore(storage, 'ana');
}

describe('library actions', () => {
  test('createMap stores a blank map of the size', async () => {
    const maps = createFakeMapStore().as('ana');
    expect(await createMap(maps, A, 'Cripta', 12, 9)).toEqual({ ok: true });
    const stored = await maps.get(A);
    expect(stored.ok && stored.value?.map).toEqual(blankMap(12, 9));
    expect(stored.ok && stored.value?.name).toBe('Cripta');
  });

  test('createMap reports the store error', async () => {
    const maps = createFakeMapStore({ limit: 0 }).as('ana');
    expect(await createMap(maps, A, 'Cripta', 12, 9)).toEqual({ ok: false, error: 'too_many' });
  });

  test('renameMap changes only the name', async () => {
    const maps = createFakeMapStore().as('ana');
    await createMap(maps, A, 'Cripta', 12, 9);
    expect(await renameMap(maps, memoryDrafts(), A, 'Torre')).toEqual({ ok: true });
    const stored = await maps.get(A);
    expect(stored.ok && stored.value?.name).toBe('Torre');
    expect(stored.ok && stored.value?.map).toEqual(blankMap(12, 9));
  });

  test('renameMap and duplicateMap on a missing map', async () => {
    const maps = createFakeMapStore().as('ana');
    expect(await renameMap(maps, memoryDrafts(), A, 'Torre')).toEqual({
      ok: false,
      error: 'not_found',
    });
    expect(await duplicateMap(maps, A, B)).toEqual({ ok: false, error: 'not_found' });
  });

  test('renameMap and duplicateMap pass on errors', async () => {
    const maps = createFakeMapStore({ failWith: 'network' }).as('ana');
    expect(await renameMap(maps, memoryDrafts(), A, 'Torre')).toEqual({
      ok: false,
      error: 'network',
    });
    expect(await duplicateMap(maps, A, B)).toEqual({ ok: false, error: 'network' });
  });

  test('renameMap reports an invalid name', async () => {
    const maps = createFakeMapStore().as('ana');
    await createMap(maps, A, 'Cripta', 12, 9);
    expect(await renameMap(maps, memoryDrafts(), A, '   ')).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  test('duplicateMap copies the map under a new id and name', async () => {
    const maps = createFakeMapStore().as('ana');
    await createMap(maps, A, 'Cripta', 12, 9);
    expect(await duplicateMap(maps, A, B)).toEqual({ ok: true });
    const copy = await maps.get(B);
    expect(copy.ok && copy.value?.name).toBe('Cripta (copia)');
    expect(copy.ok && copy.value?.map).toEqual(blankMap(12, 9));
    const original = await maps.get(A);
    expect(original.ok && original.value?.name).toBe('Cripta');
  });

  test('duplicateMap reports the limit', async () => {
    const maps = createFakeMapStore({ limit: 1 }).as('ana');
    await createMap(maps, A, 'Cripta', 12, 9);
    expect(await duplicateMap(maps, A, B)).toEqual({ ok: false, error: 'too_many' });
  });

  test('renaming rebases a draft that started from the renamed version, so saving it is no conflict', async () => {
    const maps = createFakeMapStore().as('ana');
    const drafts = memoryDrafts();
    await createMap(maps, A, 'Cripta', 12, 9);
    const before = await maps.get(A);
    const base = (before.ok && before.value?.updatedAt) as string;
    const edited = { ...blankMap(12, 9), fog: false };
    drafts.save(A, { name: 'Cripta', map: edited, baseUpdatedAt: base });
    expect(await renameMap(maps, drafts, A, 'Torre')).toEqual({ ok: true });
    const after = await maps.get(A);
    const draft = drafts.load(A);
    expect(draft?.baseUpdatedAt).toBe(after.ok ? after.value?.updatedAt : null);
    expect(draft?.baseUpdatedAt).not.toBe(base);
    expect(draft?.name).toBe('Torre');
    expect(draft?.map).toEqual(edited);
    const saved = await maps.update(
      { id: A, name: 'Torre', map: edited },
      draft?.baseUpdatedAt as string,
    );
    expect(saved.ok).toBe(true);
  });

  test('renaming leaves a draft from another version, or none, as it is', async () => {
    const maps = createFakeMapStore().as('ana');
    const drafts = memoryDrafts();
    await createMap(maps, A, 'Cripta', 12, 9);
    expect(await renameMap(maps, drafts, A, 'Torre')).toEqual({ ok: true });
    expect(drafts.load(A)).toBeNull();
    drafts.save(A, { name: 'Cripta', map: blankMap(12, 9), baseUpdatedAt: 'older' });
    await renameMap(maps, drafts, A, 'Torre 2');
    expect(drafts.load(A)).toEqual({
      name: 'Cripta',
      map: blankMap(12, 9),
      baseUpdatedAt: 'older',
    });
  });

  test('a failed rename leaves the draft alone', async () => {
    const maps = createFakeMapStore().as('ana');
    const drafts = memoryDrafts();
    await createMap(maps, A, 'Cripta', 12, 9);
    const before = await maps.get(A);
    const base = (before.ok && before.value?.updatedAt) as string;
    drafts.save(A, { name: 'Cripta', map: blankMap(12, 9), baseUpdatedAt: base });
    expect(await renameMap(maps, drafts, A, '  ')).toEqual({ ok: false, error: 'invalid' });
    expect(drafts.load(A)?.baseUpdatedAt).toBe(base);
  });

  test('saveDraftAsNewMap stores the draft under the new id and forgets the old draft', async () => {
    const maps = createFakeMapStore().as('ana');
    const drafts = memoryDrafts();
    const draft = { name: 'Perdido', map: { ...blankMap(7, 7), fog: false }, baseUpdatedAt: 'x' };
    drafts.save(A, draft);
    expect(await saveDraftAsNewMap(maps, drafts, A, B, draft)).toEqual({ ok: true });
    const stored = await maps.get(B);
    expect(stored.ok && stored.value?.name).toBe('Perdido');
    expect(stored.ok && stored.value?.map.fog).toBe(false);
    expect(drafts.load(A)).toBeNull();
  });

  test('saveDraftAsNewMap keeps the old draft when the store refuses', async () => {
    const maps = createFakeMapStore({ limit: 0 }).as('ana');
    const drafts = memoryDrafts();
    const draft = { name: 'Perdido', map: blankMap(7, 7), baseUpdatedAt: 'x' };
    drafts.save(A, draft);
    expect(await saveDraftAsNewMap(maps, drafts, A, B, draft)).toEqual({
      ok: false,
      error: 'too_many',
    });
    expect(drafts.load(A)).toEqual(draft);
  });
});

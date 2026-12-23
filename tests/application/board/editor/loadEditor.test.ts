import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { paintTerrain } from '../../../../src/application/board/editor/commands/paint';
import {
  createDraftStore,
  type DraftStorage,
  NEVER_SAVED,
} from '../../../../src/application/board/editor/draftStore';
import { loadEditor } from '../../../../src/application/board/editor/loadEditor';
import { mapErrorMessage } from '../../../../src/application/board/messages';
import { createFakeMapStore } from '../../../fakes/fakeMaps';

const ID = '11111111-1111-4111-8111-111111111111';

function setup(failWith?: 'network' | 'unknown') {
  const items = new Map<string, string>();
  const storage: DraftStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
  const drafts = createDraftStore(storage, 'ana');
  const maps = createFakeMapStore().as('ana');
  const offline = createFakeMapStore(failWith ? { failWith } : {}).as('ana');
  return { items, drafts, maps, offline };
}

const create = async (maps: ReturnType<typeof setup>['maps']) => {
  const map = blankMap(8, 6);
  const result = await maps.create({ id: ID, name: 'Cripta', map });
  return { map, updatedAt: (result.ok && result.value.updatedAt) as string };
};

describe('loadEditor', () => {
  test('opens the stored map when there is no draft', async () => {
    const { maps, drafts } = setup();
    const { updatedAt } = await create(maps);
    const loaded = await loadEditor(maps, drafts, ID);
    expect(loaded.ok && loaded.start).toMatchObject({
      name: 'Cripta',
      baseUpdatedAt: updatedAt,
      stale: false,
    });
    expect(loaded.ok && loaded.start.map).toBe(loaded.ok && loaded.start.saved);
    expect(loaded.ok && loaded.start.map.width).toBe(8);
  });

  test('a draft with changes wins, and starts from the version it was made on', async () => {
    const { maps, drafts } = setup();
    const { map, updatedAt } = await create(maps);
    const edited = paintTerrain(map, { x: 1, y: 1 }, 'water', 1);
    drafts.save(ID, { name: 'Cripta', map: edited, baseUpdatedAt: updatedAt });
    const loaded = await loadEditor(maps, drafts, ID);
    expect(loaded.ok && loaded.start.map).toEqual(edited);
    expect(loaded.ok && loaded.start.saved).toEqual(map);
    expect(loaded.ok && loaded.start.map).not.toBe(loaded.ok && loaded.start.saved);
    expect(loaded.ok && loaded.start.baseUpdatedAt).toBe(updatedAt);
    expect(loaded.ok && loaded.start.stale).toBe(false);
  });

  test('a draft from an older version is kept so that saving shows the conflict', async () => {
    const { maps, drafts } = setup();
    const { map } = await create(maps);
    drafts.save(ID, { name: 'Cripta', map, baseUpdatedAt: 'older' });
    const loaded = await loadEditor(maps, drafts, ID);
    expect(loaded.ok && loaded.start.baseUpdatedAt).toBe('older');
    expect(loaded.ok && loaded.start.stale).toBe(true);
  });

  test('a draft identical to the stored map is dropped', async () => {
    const { maps, drafts, items } = setup();
    const { map, updatedAt } = await create(maps);
    drafts.save(ID, { name: 'Cripta', map, baseUpdatedAt: updatedAt });
    const loaded = await loadEditor(maps, drafts, ID);
    expect(loaded.ok && loaded.start.map).toBe(loaded.ok && loaded.start.saved);
    expect(items.size).toBe(0);
  });

  test('a draft whose background differs is a change', async () => {
    const { maps, drafts } = setup();
    const { map, updatedAt } = await create(maps);
    const asset = '9b2f1c52-3d4e-4f60-8a71-0c5d6e7f8091';
    drafts.save(ID, {
      name: 'Cripta',
      map: { ...map, background: { assetId: asset } },
      baseUpdatedAt: updatedAt,
    });
    const loaded = await loadEditor(maps, drafts, ID);
    expect(loaded.ok && loaded.start.map.background).toEqual({ assetId: asset });
  });

  test('a map that does not exist is not found, and its draft is handed back, not dropped', async () => {
    const { maps, drafts, items } = setup();
    const draft = { name: 'Cripta', map: blankMap(5, 5), baseUpdatedAt: 'x' };
    drafts.save(ID, draft);
    expect(await loadEditor(maps, drafts, ID)).toEqual({
      ok: false,
      message: mapErrorMessage('not_found'),
      orphan: draft,
    });
    expect(items.size).toBe(1);
  });

  test('a map that was never stored opens from its draft, which has no stored map to compare with', async () => {
    const { maps, drafts, items } = setup();
    const map = blankMap(6, 6);
    drafts.save(ID, { name: 'Cripta', map, baseUpdatedAt: NEVER_SAVED });
    expect(await loadEditor(maps, drafts, ID)).toEqual({
      ok: true,
      start: { name: 'Cripta', saved: null, map, baseUpdatedAt: NEVER_SAVED, stale: false },
    });
    expect(items.size).toBe(1);
  });

  test('a draft of a map that was never stored, when the map has been stored since, is a change from an older version', async () => {
    const { maps, drafts } = setup();
    const { map } = await create(maps);
    drafts.save(ID, { name: 'Cripta', map, baseUpdatedAt: NEVER_SAVED });
    const loaded = await loadEditor(maps, drafts, ID);
    expect(loaded.ok && loaded.start.stale).toBe(true);
  });

  test('a map that does not exist and has no draft is just not found', async () => {
    const { maps, drafts } = setup();
    expect(await loadEditor(maps, drafts, ID)).toEqual({
      ok: false,
      message: mapErrorMessage('not_found'),
      orphan: null,
    });
  });

  test('with no connection the draft opens the map on its own', async () => {
    const { offline, drafts } = setup('network');
    const map = blankMap(7, 7);
    drafts.save(ID, { name: 'Cripta', map, baseUpdatedAt: 'v1' });
    const loaded = await loadEditor(offline, drafts, ID);
    expect(loaded).toEqual({
      ok: true,
      start: { name: 'Cripta', saved: null, map, baseUpdatedAt: 'v1', stale: false },
    });
  });

  test('with no connection and no draft there is only the message', async () => {
    const { offline, drafts } = setup('network');
    expect(await loadEditor(offline, drafts, ID)).toEqual({
      ok: false,
      message: mapErrorMessage('network'),
      orphan: null,
    });
  });

  test('another error does not open the draft', async () => {
    const { offline, drafts } = setup('unknown');
    drafts.save(ID, { name: 'Cripta', map: blankMap(7, 7), baseUpdatedAt: 'v1' });
    expect(await loadEditor(offline, drafts, ID)).toEqual({
      ok: false,
      message: mapErrorMessage('unknown'),
      orphan: null,
    });
  });
});

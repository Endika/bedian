// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import {
  clearLocalData,
  createDraftStore,
  type DraftStorage,
  draftKey,
  NEVER_SAVED,
  overwriteMap,
  saveMap,
} from '../../../../src/application/board/editor/draftStore';
import type { MapRepository } from '../../../../src/application/board/MapRepository';
import { toColumns } from '../../../../src/application/board/mapCodec';
import { DRAFT_KEPT_MESSAGE, mapErrorMessage } from '../../../../src/application/board/messages';
import { simpleMap } from '../../../domain/board/mapFixtures';
import { createFakeMapStore } from '../../../fakes/fakeMaps';
import { draftOf } from '../MapRepository.contract';

const ID = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

function memoryStorage(): DraftStorage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

const draft = (overrides = {}) => ({
  name: 'Cripta',
  map: simpleMap(),
  baseUpdatedAt: '2026-12-14T10:00:00.000Z',
  ...overrides,
});

describe('draftStore', () => {
  test('keys are per person and per map', () => {
    expect(draftKey('ana', ID)).toBe(`bedian.mapDraft.v1.ana.${ID}`);
    expect(draftKey('ben', ID)).not.toBe(draftKey('ana', ID));
    expect(draftKey('ana', OTHER)).not.toBe(draftKey('ana', ID));
  });

  test('a saved draft loads back the same', () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, 'ana');
    store.save(ID, draft());
    expect([...storage.items.keys()]).toEqual([draftKey('ana', ID)]);
    expect(store.load(ID)).toEqual(draft());
  });

  test('nothing saved loads as null; clear removes it', () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, 'ana');
    expect(store.load(ID)).toBeNull();
    store.save(ID, draft());
    store.clear(ID);
    expect(store.load(ID)).toBeNull();
    expect(storage.items.size).toBe(0);
  });

  test('drafts of another person or map are not seen', () => {
    const storage = memoryStorage();
    createDraftStore(storage, 'ben').save(ID, draft());
    expect(createDraftStore(storage, 'ana').load(ID)).toBeNull();
    createDraftStore(storage, 'ana').save(OTHER, draft());
    expect(createDraftStore(storage, 'ana').load(ID)).toBeNull();
  });

  test('a draft copied under another key is foreign and ignored', () => {
    const storage = memoryStorage();
    createDraftStore(storage, 'ben').save(ID, draft());
    storage.items.set(draftKey('ana', ID), storage.items.get(draftKey('ben', ID)) as string);
    expect(createDraftStore(storage, 'ana').load(ID)).toBeNull();
    storage.items.set(draftKey('ben', OTHER), storage.items.get(draftKey('ben', ID)) as string);
    expect(createDraftStore(storage, 'ben').load(OTHER)).toBeNull();
  });

  const good = () => ({
    mapId: ID,
    ownerId: 'ana',
    name: 'Cripta',
    baseUpdatedAt: '2026-12-14T10:00:00.000Z',
    columns: toColumns(simpleMap()),
  });

  test('the good envelope above does load', () => {
    const storage = memoryStorage();
    storage.items.set(draftKey('ana', ID), JSON.stringify(good()));
    expect(createDraftStore(storage, 'ana').load(ID)).toEqual(draft());
  });

  test.each([
    ['not json', '{oops'],
    ['null', 'null'],
    ['an array', '[]'],
    ['a number', '3'],
    ['no name', JSON.stringify({ ...good(), name: 5 })],
    ['a bad base', JSON.stringify({ ...good(), baseUpdatedAt: null })],
    ['no columns', JSON.stringify({ ...good(), columns: null })],
    ['columns as list', JSON.stringify({ ...good(), columns: [] })],
    [
      'another schema version',
      JSON.stringify({ ...good(), columns: { ...good().columns, schemaVersion: 5 } }),
    ],
    [
      'a bad background',
      JSON.stringify({ ...good(), columns: { ...good().columns, backgroundAssetId: 7 } }),
    ],
    [
      'data that is not a map',
      JSON.stringify({ ...good(), columns: { ...good().columns, data: { width: 3 } } }),
    ],
    [
      'a map that breaks the rules',
      JSON.stringify({
        ...good(),
        columns: { ...good().columns, data: { ...(good().columns.data as object), width: 4 } },
      }),
    ],
  ])('ignores a draft with %s', (_name, text) => {
    const storage = memoryStorage();
    storage.items.set(draftKey('ana', ID), text);
    expect(createDraftStore(storage, 'ana').load(ID)).toBeNull();
  });

  test('a null background is kept', () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, 'ana');
    store.save(ID, draft({ map: simpleMap({ background: null }) }));
    expect(store.load(ID)?.map.background).toBeNull();
  });

  test('save says whether the draft was kept', () => {
    expect(createDraftStore(memoryStorage(), 'ana').save(ID, draft())).toBe(true);
    expect(createDraftStore(null, 'ana').save(ID, draft())).toBe(false);
    const full: DraftStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    expect(createDraftStore(full, 'ana').save(ID, draft())).toBe(false);
  });

  test('a draft with a name that is not a valid map name is ignored', () => {
    const storage = memoryStorage();
    storage.items.set(draftKey('ana', ID), JSON.stringify({ ...good(), name: '   ' }));
    expect(createDraftStore(storage, 'ana').load(ID)).toBeNull();
    storage.items.set(draftKey('ana', ID), JSON.stringify({ ...good(), name: 'x'.repeat(81) }));
    expect(createDraftStore(storage, 'ana').load(ID)).toBeNull();
  });

  test('without storage or with one that throws nothing crashes', () => {
    const none = createDraftStore(null, 'ana');
    none.save(ID, draft());
    none.clear(ID);
    expect(none.load(ID)).toBeNull();
    const broken: DraftStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const store = createDraftStore(broken, 'ana');
    store.save(ID, draft());
    store.clear(ID);
    expect(store.load(ID)).toBeNull();
  });
});

describe('saveMap', () => {
  const ana = () => {
    const fake = createFakeMapStore();
    return { fake, maps: fake.as('ana') };
  };

  test('saves a new version and returns it', async () => {
    const { maps } = ana();
    const created = await maps.create(draftOf(ID));
    const base = (created.ok && created.value.updatedAt) as string;
    const outcome = await saveMap(maps, ID, {
      name: 'Cripta',
      map: simpleMap({ fog: false }),
      baseUpdatedAt: base,
    });
    expect(outcome.ok).toBe(true);
    const stored = await maps.get(ID);
    expect(stored.ok && stored.value?.map.fog).toBe(false);
    expect(outcome.ok && outcome.updatedAt).toBe(stored.ok && stored.value?.updatedAt);
  });

  test('creates the map when the draft was never saved, and the next save is a new version of it', async () => {
    const { maps } = ana();
    const first = await saveMap(maps, ID, {
      name: 'Cripta',
      map: simpleMap(),
      baseUpdatedAt: NEVER_SAVED,
    });
    expect(first.ok).toBe(true);
    const stored = await maps.get(ID);
    expect(stored.ok && stored.value?.name).toBe('Cripta');
    const second = await saveMap(maps, ID, {
      name: 'Cripta',
      map: simpleMap({ fog: false }),
      baseUpdatedAt: first.ok ? first.updatedAt : '',
    });
    expect(second.ok).toBe(true);
  });

  test('a library that is full refuses the map that was never saved, with its message', async () => {
    const fake = createFakeMapStore({ failWith: 'too_many' });
    const outcome = await saveMap(fake.as('ana'), ID, {
      name: 'Cripta',
      map: simpleMap(),
      baseUpdatedAt: NEVER_SAVED,
    });
    expect(outcome).toStrictEqual({
      ok: false,
      error: 'too_many',
      message: mapErrorMessage('too_many'),
    });
  });

  test('an invalid map is refused before asking the store', async () => {
    const { fake, maps } = ana();
    const outcome = await saveMap(maps, ID, {
      name: 'Cripta',
      map: simpleMap({ terrain: [] }),
      baseUpdatedAt: 'x',
    });
    expect(outcome).toEqual({ ok: false, error: 'invalid', message: mapErrorMessage('invalid') });
    expect(fake.calls).toEqual([]);
  });

  test('a conflict shows the conflict message', async () => {
    const { maps } = ana();
    await maps.create(draftOf(ID));
    const outcome = await saveMap(maps, ID, {
      name: 'Cripta',
      map: simpleMap(),
      baseUpdatedAt: 'old',
    });
    expect(outcome).toEqual({ ok: false, error: 'conflict', message: mapErrorMessage('conflict') });
  });

  test('a network error says the map is kept', async () => {
    const maps = createFakeMapStore({ failWith: 'network' }).as('ana');
    const outcome = await saveMap(maps, ID, {
      name: 'Cripta',
      map: simpleMap(),
      baseUpdatedAt: 'x',
    });
    expect(outcome).toEqual({ ok: false, error: 'network', message: DRAFT_KEPT_MESSAGE });
    expect(DRAFT_KEPT_MESSAGE).toBe(
      'El escriba no encuentra la biblioteca: tu mapa sigue aquí, guárdalo cuando vuelva la conexión.',
    );
  });

  test.each(['not_found', 'unknown', 'too_many'] as const)(
    'other error %s has its own message',
    async (error) => {
      const maps = createFakeMapStore({ failWith: error }).as('ana');
      const outcome = await saveMap(maps, ID, {
        name: 'Cripta',
        map: simpleMap(),
        baseUpdatedAt: 'x',
      });
      expect(outcome).toEqual({ ok: false, error, message: mapErrorMessage(error) });
    },
  );

  test('an unexpected failure is not swallowed', async () => {
    const maps = { update: () => Promise.reject(new Error('boom')) } as unknown as MapRepository;
    await expect(
      saveMap(maps, ID, { name: 'Cripta', map: simpleMap(), baseUpdatedAt: 'x' }),
    ).rejects.toThrow('boom');
  });

  test('a non-map error from the validator is rethrown', async () => {
    const poisoned = simpleMap();
    Object.defineProperty(poisoned, 'width', {
      get() {
        throw new TypeError('odd');
      },
    });
    const maps = createFakeMapStore().as('ana');
    await expect(
      saveMap(maps, ID, { name: 'Cripta', map: poisoned, baseUpdatedAt: 'x' }),
    ).rejects.toThrow('odd');
  });
});

describe('clearLocalData', () => {
  function enumerable(initial: Record<string, string>) {
    const items = new Map(Object.entries(initial));
    return {
      items,
      getItem: (key: string) => items.get(key) ?? null,
      removeItem: (key: string) => void items.delete(key),
      key: (index: number) => [...items.keys()][index] ?? null,
      get length() {
        return items.size;
      },
    };
  }

  test('removes every draft of that person and nothing else', () => {
    const storage = enumerable({
      [draftKey('ana', ID)]: 'a',
      [draftKey('ana', OTHER)]: 'b',
      [draftKey('anabel', ID)]: 'c',
      [draftKey('ben', ID)]: 'd',
      'bedian.theme': 'dark',
      'bedian.mapDraft.v1.ana': 'not a draft key',
      'bedian.dossierDraft.v1.ana.camp-1': 'e',
      'bedian.dossierDraft.v1.anabel.camp-1': 'f',
      'bedian.chatDraft.v1.ana.camp-1': 'g',
      'bedian.chatDraft.v1.anabel.camp-1': 'h',
    });
    clearLocalData('ana', storage);
    expect([...storage.items.keys()].sort()).toEqual(
      [
        'bedian.chatDraft.v1.anabel.camp-1',
        'bedian.dossierDraft.v1.anabel.camp-1',
        'bedian.mapDraft.v1.ana',
        'bedian.theme',
        draftKey('anabel', ID),
        draftKey('ben', ID),
      ].sort(),
    );
  });

  test('uses the browser storage by default', () => {
    localStorage.setItem(draftKey('ana', ID), 'a');
    localStorage.setItem(draftKey('ben', ID), 'b');
    clearLocalData('ana');
    expect(localStorage.getItem(draftKey('ana', ID))).toBeNull();
    expect(localStorage.getItem(draftKey('ben', ID))).toBe('b');
    localStorage.clear();
  });

  test('skips the slots that read as empty', () => {
    const keys: (string | null)[] = [null, draftKey('ana', ID)];
    const removed: string[] = [];
    const sparse = {
      getItem: () => null,
      removeItem: (key: string) => void removed.push(key),
      key: (index: number) => keys[index] ?? null,
      length: keys.length,
    };
    clearLocalData('ana', sparse);
    expect(removed).toEqual([draftKey('ana', ID)]);
  });

  test('is quiet without storage or with one that throws', () => {
    expect(() => clearLocalData('ana', null)).not.toThrow();
    const broken = {
      getItem: () => null,
      removeItem: () => {
        throw new Error('denied');
      },
      key: () => draftKey('ana', ID),
      length: 1,
    };
    expect(() => clearLocalData('ana', broken)).not.toThrow();
  });
});

describe('overwriteMap', () => {
  test('saves over the current version and keeps the current name', async () => {
    const maps = createFakeMapStore().as('ana');
    await maps.create(draftOf(ID));
    const first = await maps.get(ID);
    const old = (first.ok && first.value?.updatedAt) as string;
    await maps.update({ id: ID, name: 'Renombrada', map: simpleMap() }, old);
    const mine = simpleMap({ fog: false });
    const outcome = await overwriteMap(maps, ID, { name: 'Cripta', map: mine, baseUpdatedAt: old });
    expect(outcome.ok).toBe(true);
    const stored = await maps.get(ID);
    expect(stored.ok && stored.value?.name).toBe('Renombrada');
    expect(stored.ok && stored.value?.map.fog).toBe(false);
  });

  test('a map that is gone is not found; a failing store reports its error', async () => {
    const maps = createFakeMapStore().as('ana');
    const draft = { name: 'Cripta', map: simpleMap(), baseUpdatedAt: 'x' };
    expect(await overwriteMap(maps, ID, draft)).toEqual({
      ok: false,
      error: 'not_found',
      message: mapErrorMessage('not_found'),
    });
    const offline = createFakeMapStore({ failWith: 'network' }).as('ana');
    expect(await overwriteMap(offline, ID, draft)).toEqual({
      ok: false,
      error: 'network',
      message: DRAFT_KEPT_MESSAGE,
    });
  });
});

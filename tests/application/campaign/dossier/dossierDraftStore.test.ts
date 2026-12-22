import { describe, expect, test } from 'vitest';
import {
  createDossierDraftStore,
  dossierDraftPrefix,
} from '../../../../src/application/campaign/dossier/dossierDraftStore';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const CAMPAIGN = 'camp-1';

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const keyOf = (owner = 'ana', campaign = CAMPAIGN) => `${dossierDraftPrefix(owner)}${campaign}`;

/** What a draft looks like in the storage, to be broken a piece at a time. */
const envelope = (change: Record<string, unknown> = {}) => ({
  campaignId: CAMPAIGN,
  ownerId: 'ana',
  baseVersion: 2,
  dossier: makeDossier(),
  ...change,
});

function stored(value: unknown) {
  const storage = memory();
  storage.data.set(keyOf(), typeof value === 'string' ? value : JSON.stringify(value));
  return createDossierDraftStore(storage, 'ana').load(CAMPAIGN);
}

describe('dossierDraftPrefix', () => {
  test('is one per person', () => {
    expect(dossierDraftPrefix('ana')).toBe('bedian.dossierDraft.v1.ana.');
  });
});

describe('save and load', () => {
  test('give back what was kept, one campaign and one person at a time', () => {
    const storage = memory();
    const store = createDossierDraftStore(storage, 'ana');
    expect(store.save(CAMPAIGN, { dossier: makeDossier(), baseVersion: 2 })).toBe(true);
    expect(store.load(CAMPAIGN)).toEqual({ dossier: makeDossier(), baseVersion: 2 });
    expect(store.load('camp-2')).toBeNull();
    expect(createDossierDraftStore(storage, 'ben').load(CAMPAIGN)).toBeNull();
    expect([...storage.data.keys()]).toEqual([keyOf()]);
  });

  test('keep a draft that is not valid yet, as written', () => {
    const store = createDossierDraftStore(memory(), 'ana');
    const half = makeDossier({
      title: '',
      premise: '',
      scenes: [{ id: 'x', title: '', summary: '', placeIds: [], npcIds: [], treasureIds: [] }],
    });
    store.save(CAMPAIGN, { dossier: half, baseVersion: 0 });
    expect(store.load(CAMPAIGN)).toEqual({ dossier: half, baseVersion: 0 });
  });

  test('a draft from when encounters had a text for the place keeps it in the notes', () => {
    const old = {
      ...makeDossier(),
      encounters: [{ ...makeDossier().encounters[0]!, where: 'Al fondo' }],
    };
    expect(stored(envelope({ dossier: old }))?.dossier.encounters).toEqual([
      { ...makeDossier().encounters[0]!, notes: 'Huyen.\nLugar: Al fondo' },
    ]);
  });

  test('a draft with an encounter that is not one is ignored', () => {
    expect(stored(envelope({ dossier: { ...makeDossier(), encounters: [null] } }))).toBeNull();
  });

  test('nothing stored, nothing loaded', () => {
    expect(createDossierDraftStore(memory(), 'ana').load(CAMPAIGN)).toBeNull();
  });

  test('a storage that refuses is not kept and not a crash', () => {
    const refusing = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
      removeItem: () => {
        throw new Error('no');
      },
    };
    const store = createDossierDraftStore(refusing, 'ana');
    expect(store.save(CAMPAIGN, { dossier: makeDossier(), baseVersion: 0 })).toBe(false);
    expect(store.load(CAMPAIGN)).toBeNull();
    expect(() => store.clear(CAMPAIGN)).not.toThrow();
  });

  test('no storage at all is the same', () => {
    const store = createDossierDraftStore(null, 'ana');
    expect(store.save(CAMPAIGN, { dossier: makeDossier(), baseVersion: 0 })).toBe(false);
    expect(store.load(CAMPAIGN)).toBeNull();
    expect(() => store.clear(CAMPAIGN)).not.toThrow();
  });
});

describe('clear', () => {
  test('removes only that draft', () => {
    const storage = memory();
    const store = createDossierDraftStore(storage, 'ana');
    store.save(CAMPAIGN, { dossier: makeDossier(), baseVersion: 1 });
    store.save('camp-2', { dossier: makeDossier(), baseVersion: 1 });
    store.clear(CAMPAIGN);
    expect(store.load(CAMPAIGN)).toBeNull();
    expect(store.load('camp-2')).not.toBeNull();
  });
});

describe('the links of the items', () => {
  const linked = makeDossier({
    places: [{ ...makeDossier().places[0]!, mapId: id(90) }],
    encounters: [
      {
        ...makeDossier().encounters[0]!,
        placeId: id(2),
        foeList: [{ monsterId: 'giant-rat', count: 3 }],
      },
    ],
    scenes: [
      { ...makeDossier().scenes[0]!, placeIds: [id(2)], npcIds: [id(3)], treasureIds: [id(5)] },
    ],
  });
  const bare = (dossier: Dossier) => ({
    ...dossier,
    places: dossier.places.map(({ mapId: _m, ...rest }) => rest),
    encounters: dossier.encounters.map(({ placeId: _p, foeList: _f, ...rest }) => rest),
    scenes: dossier.scenes.map(({ placeIds: _i, npcIds: _n, treasureIds: _t, ...rest }) => rest),
  });

  test('are kept', () => {
    expect(stored(envelope({ dossier: linked }))).toEqual({ dossier: linked, baseVersion: 2 });
  });

  test('are left out of the stored text when they hold nothing', () => {
    const storage = memory();
    const store = createDossierDraftStore(storage, 'ana');
    store.save(CAMPAIGN, { dossier: makeDossier(), baseVersion: 1 });
    const text = storage.data.get(keyOf())!;
    for (const key of ['placeIds', 'npcIds', 'treasureIds', 'mapId', 'placeId', 'foeList']) {
      expect(text).not.toContain(key);
    }
    expect(store.load(CAMPAIGN)?.dossier).toEqual(makeDossier());
    store.save(CAMPAIGN, { dossier: linked, baseVersion: 1 });
    expect(store.load(CAMPAIGN)?.dossier).toEqual(linked);
  });

  test('a draft from before they existed reads with none', () => {
    expect(stored(envelope({ dossier: bare(linked) }))).toEqual({
      dossier: makeDossier(),
      baseVersion: 2,
    });
  });

  test.each([
    ['a map that is not text', 'places', { mapId: 5 }],
    ['people that are not a list', 'scenes', { npcIds: 'x' }],
    ['a treasure that is not text', 'scenes', { treasureIds: [5] }],
    ['a place that is not text', 'encounters', { placeId: 5 }],
    ['places that are not a list', 'scenes', { placeIds: 'x' }],
    ['places that are not text', 'scenes', { placeIds: [1] }],
    ['places that are null', 'scenes', { placeIds: null }],
    ['creatures that are null', 'encounters', { foeList: null }],
    ['a creature that is not an object', 'encounters', { foeList: [null] }],
    ['a creature with no id', 'encounters', { foeList: [{ count: 1 }] }],
    ['a creature with no count', 'encounters', { foeList: [{ monsterId: 'rat' }] }],
    [
      'a creature with a count that is text',
      'encounters',
      { foeList: [{ monsterId: 'rat', count: '1' }] },
    ],
  ] as [string, 'places' | 'encounters' | 'scenes', object][])(
    'are ignored with %s',
    (_name, section, change) => {
      const item = linked[section][0]!;
      const dossier = { ...linked, [section]: [item, { ...item, id: id(50), ...change }] };
      expect(stored(envelope({ dossier }))).toBeNull();
    },
  );
});

describe('what cannot be read back is ignored', () => {
  test('a whole envelope reads', () => {
    expect(stored(envelope())).toEqual({ dossier: makeDossier(), baseVersion: 2 });
  });

  test.each([
    ['text that is not JSON', 'not json'],
    ['a number', 3],
    ['an array', []],
    ['another campaign', envelope({ campaignId: 'other' })],
    ['another person', envelope({ ownerId: 'ben' })],
    ['a version that is not a number', envelope({ baseVersion: '2' })],
    ['a version that is not whole', envelope({ baseVersion: 1.5 })],
    ['a negative version', envelope({ baseVersion: -1 })],
    ['no dossier', envelope({ dossier: null })],
    ['a dossier with no title', envelope({ dossier: { ...makeDossier(), title: undefined } })],
    ['a dossier with no premise', envelope({ dossier: { ...makeDossier(), premise: 1 } })],
    ['a dossier with no hook', envelope({ dossier: { ...makeDossier(), hook: null } })],
    ['a section that is not a list', envelope({ dossier: { ...makeDossier(), npcs: {} } })],
    ['a section that is missing', envelope({ dossier: { ...makeDossier(), secrets: undefined } })],
    [
      'an item with a field that is not text',
      envelope({
        dossier: { ...makeDossier(), places: [{ id: 'a', name: 'x', description: 1, secret: '' }] },
      }),
    ],
    [
      'an item with no id',
      envelope({ dossier: { ...makeDossier(), scenes: [{ title: 'x', summary: '' }] } }),
    ],
    [
      'a list where only the first item is valid',
      envelope({ dossier: { ...makeDossier(), scenes: [makeDossier().scenes[0], 3] } }),
    ],
    ['an item that is not an object', envelope({ dossier: { ...makeDossier(), scenes: [3] } })],
  ] as [string, unknown][])('%s', (_name, value) => {
    expect(stored(value)).toBeNull();
  });

  test('leaves out the fields it does not know', () => {
    const dossier = {
      ...makeDossier(),
      extra: 1,
      scenes: [{ ...makeDossier().scenes[0], extra: 2 }],
    };
    expect(stored(envelope({ dossier }))).toEqual({ dossier: makeDossier(), baseVersion: 2 });
  });
});

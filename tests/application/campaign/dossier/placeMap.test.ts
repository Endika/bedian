import { describe, expect, test } from 'vitest';
import {
  MAP_LIMIT,
  type MapRepository,
  type MapSummary,
  mapTotal,
} from '../../../../src/application/board/MapRepository';
import { mapErrorMessage } from '../../../../src/application/board/messages';
import {
  libraryFullMessage,
  placeMapState,
} from '../../../../src/application/campaign/dossier/placeMap';

const summary = (n: number): MapSummary => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  name: `Mapa ${n}`,
  width: 20,
  height: 15,
  updatedAt: '2026-12-16T10:00:00.000Z',
});

describe('placeMapState', () => {
  const owned = [summary(1), summary(2)];

  test('a place with no map has none', () => {
    expect(placeMapState(null, owned)).toStrictEqual({ kind: 'none' });
    expect(placeMapState(null, [])).toStrictEqual({ kind: 'none' });
  });

  test('a map the person owns is linked, and it is that one', () => {
    expect(placeMapState(summary(2).id, owned)).toStrictEqual({ kind: 'linked', map: owned[1] });
  });

  test('a map that is not owned any more is missing', () => {
    expect(placeMapState(summary(3).id, owned)).toStrictEqual({ kind: 'missing' });
    expect(placeMapState(summary(1).id, [])).toStrictEqual({ kind: 'missing' });
  });
});

describe('mapTotal', () => {
  test('counts the maps that cannot be read too', () => {
    expect(mapTotal({ maps: [summary(1), summary(2)], unreadableIds: ['x'] })).toBe(3);
    expect(mapTotal({ maps: [], unreadableIds: [] })).toBe(0);
  });
});

describe('libraryFullMessage', () => {
  const library = (maps: number, unreadable = 0): MapRepository =>
    ({
      list: async () => ({
        ok: true,
        value: {
          maps: Array.from({ length: maps }, (_, n) => summary(n)),
          unreadableIds: Array.from({ length: unreadable }, (_, n) => `bad-${n}`),
        },
      }),
    }) as unknown as MapRepository;

  test('says nothing while there is room for one more', async () => {
    expect(await libraryFullMessage(library(0))).toBeNull();
    expect(await libraryFullMessage(library(MAP_LIMIT - 1))).toBeNull();
  });

  test('says the library is full at the limit, and counts the unreadable maps', async () => {
    expect(await libraryFullMessage(library(MAP_LIMIT))).toBe(mapErrorMessage('too_many'));
    expect(await libraryFullMessage(library(MAP_LIMIT - 1, 1))).toBe(mapErrorMessage('too_many'));
  });

  test('says why the library could not be read', async () => {
    const broken = { list: async () => ({ ok: false, error: 'network' }) } as MapRepository;
    expect(await libraryFullMessage(broken)).toBe(mapErrorMessage('network'));
  });
});

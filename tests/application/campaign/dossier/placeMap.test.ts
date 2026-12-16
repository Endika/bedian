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
  type Shelf,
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
  const ready = (total: number): Shelf => ({ status: 'ready', maps: [], total });
  const outlineOf = (total: number) => ({
    outline: async () => ({ ok: true, value: { maps: [], total } }),
  });
  const never = {
    outline: async () => {
      throw new Error('the library must not be read when the shelf is there');
    },
  } as unknown as MapRepository;

  test('goes by the shelf when it is there, and does not read the library', async () => {
    expect(await libraryFullMessage(ready(0), never)).toBeNull();
    expect(await libraryFullMessage(ready(MAP_LIMIT - 1), never)).toBeNull();
    expect(await libraryFullMessage(ready(MAP_LIMIT), never)).toBe(mapErrorMessage('too_many'));
    expect(await libraryFullMessage(ready(MAP_LIMIT + 1), never)).toBe(mapErrorMessage('too_many'));
  });

  test.each([[{ status: 'loading' }], [{ status: 'failed', message: 'x' }]] as const)(
    'reads the outline of the library when the shelf is %o',
    async (shelf) => {
      const at = (total: number) => outlineOf(total) as unknown as MapRepository;
      expect(await libraryFullMessage(shelf, at(MAP_LIMIT - 1))).toBeNull();
      expect(await libraryFullMessage(shelf, at(MAP_LIMIT))).toBe(mapErrorMessage('too_many'));
    },
  );

  test('says why the library could not be read', async () => {
    const broken = { outline: async () => ({ ok: false, error: 'network' }) } as MapRepository;
    expect(await libraryFullMessage({ status: 'loading' }, broken)).toBe(
      mapErrorMessage('network'),
    );
  });
});

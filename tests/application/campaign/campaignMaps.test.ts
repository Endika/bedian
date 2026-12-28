import { describe, expect, test } from 'vitest';
import type { BoardSummary } from '../../../src/application/board/BoardGateway';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  type CampaignMapsDeps,
  deleteMaps,
  deleteMapsLabel,
  mapsOfCampaign,
  sharedMapMessage,
} from '../../../src/application/campaign/campaignMaps';
import { makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { createFakeMapStore } from '../../fakes/fakeMaps';

const SQUARE = '11111111-1111-4111-8111-111111111111';
const MILL = '22222222-2222-4222-8222-222222222222';
const INN = '33333333-3333-4333-8333-333333333333';
const LOOSE = '44444444-4444-4444-8444-444444444444';
const GONE = '55555555-5555-4555-8555-555555555555';
const FAILED = { ok: false, error: 'network' } as const;

const boardFrom = (sourceMapId: string | null): BoardSummary => ({
  id: `b-${sourceMapId}`,
  name: 'Tablero',
  version: 1,
  createdAt: '',
  sourceMapId,
  active: false,
});

async function world() {
  const store = createFakeCampaignStore();
  const all = createFakeDossierStore({ campaigns: store });
  const maps = createFakeMapStore().as('ana');
  for (const [id, name] of [
    [SQUARE, 'Plaza'],
    [MILL, 'Molino'],
    [INN, 'Taberna'],
    [LOOSE, 'Suelto'],
  ] as const) {
    await maps.create({ id, name, map: blankMap(5, 5) });
  }
  const boards = new Map<string, BoardSummary[]>();
  const add = async (title: string, linked: string[], played: (string | null)[], owner = 'ana') => {
    const id = store.seedCampaign(owner, title);
    boards.set(id, played.map(boardFrom));
    const base = makeDossier();
    const places = linked.map((mapId, n) => ({
      ...(base.places[0] as (typeof base.places)[number]),
      id: `66666666-6666-4666-8666-66666666666${n}`,
      mapId,
    }));
    await all.as(owner).save(id, { ...base, places }, 0);
    return id;
  };
  const deps: CampaignMapsDeps = {
    campaigns: store.as('ana'),
    dossiers: all.as('ana'),
    board: { listBoards: async (id) => ({ ok: true, value: boards.get(id) ?? [] }) },
    maps,
  };
  return { store, all, maps, add, deps };
}

const byName = (one: { name: string }, other: { name: string }) =>
  one.name.localeCompare(other.name);

describe('the maps of a campaign', () => {
  test('are those of its places and of its boards that are still in the library', async () => {
    const { add, deps } = await world();
    const id = await add('La mina', [SQUARE, GONE], [MILL, SQUARE, null]);
    const found = await mapsOfCampaign(deps, id);
    expect([...(found?.own ?? [])].sort(byName)).toStrictEqual([
      { id: MILL, name: 'Molino' },
      { id: SQUARE, name: 'Plaza' },
    ]);
    expect(found?.shared).toStrictEqual([]);
  });

  test('leave apart those another campaign plays on or links to', async () => {
    const { add, deps } = await world();
    const id = await add('La mina', [SQUARE, MILL, INN], []);
    await add('El faro', [], [INN]);
    await add('La torre', [MILL, LOOSE], []);
    const found = await mapsOfCampaign(deps, id);
    expect(found?.own).toStrictEqual([{ id: SQUARE, name: 'Plaza' }]);
    expect([...(found?.shared ?? [])].sort(byName)).toStrictEqual([
      { id: MILL, name: 'Molino', titles: ['La torre'] },
      { id: INN, name: 'Taberna', titles: ['El faro'] },
    ]);
  });

  test('do not mind a campaign without a dossier, nor one where the person only plays', async () => {
    const { store, add, deps } = await world();
    const id = await add('La mina', [SQUARE], []);
    store.seedCampaign('ana', 'Vacía');
    const other = await add('Ajena', [SQUARE], [SQUARE], 'berta');
    store.addPlayer(other, 'ana');
    expect((await mapsOfCampaign(deps, id))?.own).toHaveLength(1);
  });

  test('are unknown when anything that could use them cannot be read', async () => {
    const { all, add, deps } = await world();
    const id = await add('La mina', [SQUARE], []);
    const other = await add('El faro', [SQUARE], []);
    const missing = async () => FAILED;
    for (const broken of [
      { campaigns: { listMine: missing } },
      { maps: { outline: missing } },
      { board: { listBoards: missing } },
      { dossiers: { load: missing } },
    ]) {
      expect(await mapsOfCampaign({ ...deps, ...broken }, id)).toBeNull();
    }
    all.corrupt(other, { places: 'none' });
    expect(await mapsOfCampaign(deps, id)).toBeNull();
  });
});

describe('what is said of them', () => {
  test('how many go, by name', () => {
    const plaza = { id: SQUARE, name: 'Plaza' };
    expect(deleteMapsLabel({ own: [plaza], shared: [] })).toBe(
      'Borrar también su mapa de tu biblioteca: «Plaza»',
    );
    expect(deleteMapsLabel({ own: [plaza, { id: MILL, name: 'Molino' }], shared: [] })).toBe(
      'Borrar también sus 2 mapas de tu biblioteca: «Plaza» y «Molino»',
    );
  });

  test('and why one stays', () => {
    expect(sharedMapMessage({ name: 'Taberna', titles: ['El faro', 'La torre'] })).toBe(
      '«Taberna» se conserva: también está en «El faro» y «La torre».',
    );
  });
});

describe('deleting them', () => {
  test('takes those and no other, and has nothing to add', async () => {
    const { maps } = await world();
    const own = [
      { id: SQUARE, name: 'Plaza' },
      { id: MILL, name: 'Molino' },
    ];
    expect(await deleteMaps(maps, own)).toBe('');
    const left = await maps.outline();
    expect(left.ok && left.value.maps.map(({ name }) => name).sort()).toStrictEqual([
      'Suelto',
      'Taberna',
    ]);
  });

  test('goes on after one that fails, and tells which are left', async () => {
    const { maps } = await world();
    const own = [
      { id: SQUARE, name: 'Plaza' },
      { id: MILL, name: 'Molino' },
      { id: INN, name: 'Taberna' },
    ];
    const failing = (...ids: string[]) => ({
      delete: async (id: string) => (ids.includes(id) ? FAILED : maps.delete(id)),
    });
    expect(await deleteMaps(failing(SQUARE), own)).toBe(
      ' En tu biblioteca queda «Plaza»: no se ha podido borrar.',
    );
    expect((await maps.outline()).ok).toBe(true);
    expect(await maps.get(INN)).toStrictEqual({ ok: true, value: null });
    expect(await deleteMaps(failing(SQUARE, MILL), own.slice(0, 2))).toBe(
      ' En tu biblioteca quedan «Plaza» y «Molino»: no se ha podido borrar.',
    );
  });
});

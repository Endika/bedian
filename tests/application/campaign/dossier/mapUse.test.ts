import { expect, test } from 'vitest';
import {
  MAP_USE_UNKNOWN_MESSAGE,
  mapUseNote,
} from '../../../../src/application/campaign/dossier/mapUse';
import { makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../../fakes/fakeDossiers';

const CAVE = '11111111-1111-4111-8111-111111111111';
const TOWER = '22222222-2222-4222-8222-222222222222';
const KEPT = 'Los tableros ya creados se conservan; los lugares sin visitar se quedarán sin mapa.';

function table() {
  const store = createFakeCampaignStore();
  const all = createFakeDossierStore({ campaigns: store });
  const add = async (title: string, mapIds: (string | null)[], owner = 'ana') => {
    const id = store.seedCampaign(owner, title);
    const base = makeDossier();
    const place = base.places[0] as (typeof base.places)[number];
    const places = mapIds.map((mapId, n) =>
      n === 0
        ? { ...place, mapId }
        : { ...place, id: `44444444-4444-4444-8444-44444444444${n}`, mapId },
    );
    expect(await all.as(owner).save(id, { ...base, places }, 0)).toMatchObject({ ok: true });
    return id;
  };
  return { store, all, add, campaigns: store.as('ana'), dossiers: all.as('ana') };
}

test('says how many places of a campaign the map is in', async () => {
  const { add, campaigns, dossiers } = table();
  await add('La mina', [CAVE, TOWER, CAVE]);
  expect(await mapUseNote(campaigns, dossiers, CAVE)).toBe(`Lo usa «La mina» (2 lugares). ${KEPT}`);
  expect(await mapUseNote(campaigns, dossiers, TOWER)).toBe(`Lo usa «La mina» (1 lugar). ${KEPT}`);
});

test('names every campaign that uses it, and none of the others', async () => {
  const { store, add, campaigns, dossiers } = table();
  await add('La mina', [CAVE]);
  await add('El faro', [CAVE]);
  await add('La torre', [TOWER, null]);
  store.seedCampaign('ana', 'Sin dosier');
  const note = await mapUseNote(campaigns, dossiers, CAVE);
  expect(note).toMatch(/^Lo usan «[^»]+» \(1 lugar\) y «[^»]+» \(1 lugar\)\. /);
  expect(note).toContain('«La mina»');
  expect(note).toContain('«El faro»');
});

test('says nothing when no campaign uses it', async () => {
  const { store, add, campaigns, dossiers } = table();
  await add('La torre', [TOWER]);
  store.seedCampaign('ana', 'Sin dosier');
  expect(await mapUseNote(campaigns, dossiers, CAVE)).toBeNull();
});

test('does not ask for the dossier of a table where the person only plays', async () => {
  const { store, add, campaigns } = table();
  store.addPlayer(await add('Ajena', [CAVE], 'berta'), 'ana');
  const load = async () => {
    throw new Error('asked');
  };
  expect(await mapUseNote(campaigns, { load }, CAVE)).toBeNull();
});

test('admits it when it could not look, unless what it saw is enough', async () => {
  const { add, campaigns, dossiers } = table();
  const mine = await add('La mina', [CAVE]);
  const lost = await add('El faro', [TOWER]);
  const failed = { ok: false, error: 'network' } as const;
  const load = (id: string) => (id === lost ? Promise.resolve(failed) : dossiers.load(id));
  expect(await mapUseNote({ listMine: async () => failed }, dossiers, CAVE)).toBe(
    MAP_USE_UNKNOWN_MESSAGE,
  );
  expect(await mapUseNote(campaigns, { load }, TOWER)).toBe(MAP_USE_UNKNOWN_MESSAGE);
  expect(await mapUseNote(campaigns, { load }, CAVE)).toContain('Lo usa «La mina»');
  expect(mine).not.toBe(lost);
});

test('admits it when a dossier cannot be read', async () => {
  const { all, add, campaigns, dossiers } = table();
  all.corrupt(await add('La mina', [CAVE]), { places: 'none' });
  expect(await mapUseNote(campaigns, dossiers, CAVE)).toBe(MAP_USE_UNKNOWN_MESSAGE);
});

import { expect, test } from 'vitest';
import type { CampaignAccess } from '../../../src/application/campaign/CampaignAccess';
import {
  type DossierRepository,
  type DossierResult,
  NO_DOSSIER_VERSION,
} from '../../../src/application/campaign/dossier/DossierRepository';
import { prepareFromCatalog } from '../../../src/application/catalog/prepareFromCatalog';
import { makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';

const USER = 'ana';
const ENTRY = { title: 'La cripta de Arnel', dossier: makeDossier({ title: 'Cripta' }) };

function world(saves: readonly DossierResult<number>[] = []) {
  const store = createFakeCampaignStore();
  const real = createFakeDossierStore({ campaigns: store }).as(USER);
  const attempts: { campaignId: string; version: number }[] = [];
  const queue = [...saves];
  const dossiers: DossierRepository = {
    ...real,
    save: (campaignId, dossier, version) => {
      attempts.push({ campaignId, version });
      const next = queue.shift();
      return next ? Promise.resolve(next) : real.save(campaignId, dossier, version);
    },
  };
  return { store, campaigns: store.as(USER), real, dossiers, attempts };
}

test('creates the campaign with the title of the adventure and saves its dossier at version 0', async () => {
  const w = world();
  const result = await prepareFromCatalog(w.campaigns, w.dossiers, ENTRY);
  const mine = await w.campaigns.listMine();
  if (!mine.ok) throw new Error('no list');
  expect(mine.value.map((c) => [c.title, c.role, c.kind])).toEqual([
    ['La cripta de Arnel', 'gm', 'campaign'],
  ]);
  const id = mine.value[0]!.id;
  expect(result).toEqual({ kind: 'ready', campaignId: id });
  expect(w.attempts).toEqual([{ campaignId: id, version: NO_DOSSIER_VERSION }]);
  expect(await w.real.load(id)).toEqual({
    ok: true,
    value: { dossier: ENTRY.dossier, version: 1 },
  });
});

test('tries the dossier once more when the first save fails', async () => {
  const w = world([{ ok: false, error: 'network' }]);
  const result = await prepareFromCatalog(w.campaigns, w.dossiers, ENTRY);
  expect(w.attempts).toHaveLength(2);
  expect(w.attempts[1]).toEqual({ campaignId: w.attempts[0]!.campaignId, version: 0 });
  expect(result).toEqual({ kind: 'ready', campaignId: w.attempts[0]!.campaignId });
});

test('keeps the campaign and says so when the dossier fails twice', async () => {
  const w = world([
    { ok: false, error: 'network' },
    { ok: false, error: 'unknown' },
  ]);
  const result = await prepareFromCatalog(w.campaigns, w.dossiers, ENTRY);
  expect(w.attempts).toHaveLength(2);
  expect(result).toEqual({ kind: 'dossier_unsaved', campaignId: w.attempts[0]!.campaignId });
  const mine = await w.campaigns.listMine();
  expect(mine.ok && mine.value).toHaveLength(1);
});

test('saves nothing when the campaign cannot be created', async () => {
  const store = createFakeCampaignStore({ failWith: 'too_many' });
  const w = world();
  const campaigns: CampaignAccess = store.as(USER);
  const result = await prepareFromCatalog(campaigns, w.dossiers, ENTRY);
  expect(result).toEqual({ kind: 'campaign_error', error: 'too_many' });
  expect(w.attempts).toEqual([]);
});

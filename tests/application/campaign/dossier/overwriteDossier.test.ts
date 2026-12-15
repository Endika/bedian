import { describe, expect, test } from 'vitest';
import { NO_DOSSIER_VERSION } from '../../../../src/application/campaign/dossier/DossierRepository';
import { overwriteDossier } from '../../../../src/application/campaign/dossier/overwriteDossier';
import { makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../../fakes/fakeDossiers';

function world(failWith?: 'network') {
  const campaigns = createFakeCampaignStore();
  const store = createFakeDossierStore(failWith ? { campaigns, failWith } : { campaigns });
  const id = campaigns.seedCampaign('ana', 'La mina');
  return { dossiers: store.as('ana'), id, store };
}

describe('overwriteDossier', () => {
  test('takes the place of what someone else saved in between', async () => {
    const { dossiers, id } = world();
    await dossiers.save(id, makeDossier({ title: 'Uno' }), NO_DOSSIER_VERSION);
    await dossiers.save(id, makeDossier({ title: 'Dos' }), 1);
    expect(await overwriteDossier(dossiers, id, makeDossier({ title: 'Mío' }))).toEqual({
      ok: true,
      value: 3,
    });
    expect(await dossiers.load(id)).toEqual({
      ok: true,
      value: { dossier: makeDossier({ title: 'Mío' }), version: 3 },
    });
  });

  test('writes a first dossier when there is none', async () => {
    const { dossiers, id } = world();
    expect(await overwriteDossier(dossiers, id, makeDossier())).toEqual({ ok: true, value: 1 });
  });

  test('a load that fails is the answer, and nothing is saved', async () => {
    const { dossiers, id, store } = world('network');
    expect(await overwriteDossier(dossiers, id, makeDossier())).toEqual({
      ok: false,
      error: 'network',
    });
    expect(store.calls).toEqual(['load:ana']);
  });
});

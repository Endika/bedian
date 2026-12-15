import { describe, expect, test } from 'vitest';
import { NO_DOSSIER_VERSION } from '../../../../src/application/campaign/dossier/DossierRepository';
import { openDossier } from '../../../../src/application/campaign/dossier/openDossier';
import { makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../../fakes/fakeDossiers';

function world(options: { campaignFails?: 'network'; dossierFails?: 'unknown' } = {}) {
  const campaigns = createFakeCampaignStore(
    options.campaignFails ? { failWith: options.campaignFails } : {},
  );
  const dossiers = createFakeDossierStore(
    options.dossierFails ? { campaigns, failWith: options.dossierFails } : { campaigns },
  );
  const id = campaigns.seedCampaign('ana', 'La mina');
  return { campaigns, dossiers, id };
}

describe('openDossier', () => {
  test('a gm without a dossier gets none, at the version before the first save', async () => {
    const { campaigns, dossiers, id } = world();
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id)).toEqual({
      kind: 'ready',
      campaignTitle: 'La mina',
      dossier: null,
      version: NO_DOSSIER_VERSION,
      unreadable: false,
    });
  });

  test('a gm with a dossier gets it with its version', async () => {
    const { campaigns, dossiers, id } = world();
    await dossiers.as('ana').save(id, makeDossier(), NO_DOSSIER_VERSION);
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id)).toEqual({
      kind: 'ready',
      campaignTitle: 'La mina',
      dossier: makeDossier(),
      version: 1,
      unreadable: false,
    });
  });

  test('a dossier that cannot be read comes empty, with its version, and says so', async () => {
    const { campaigns, dossiers, id } = world();
    await dossiers.as('ana').save(id, makeDossier(), NO_DOSSIER_VERSION);
    dossiers.corrupt(id, 'garbage');
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id)).toEqual({
      kind: 'ready',
      campaignTitle: 'La mina',
      dossier: null,
      version: 1,
      unreadable: true,
    });
  });

  test('a player is told so and the dossier is never asked for', async () => {
    const { campaigns, dossiers, id } = world();
    campaigns.addPlayer(id, 'ben');
    expect(await openDossier(campaigns.as('ben'), dossiers.as('ben'), id)).toEqual({
      kind: 'not_gm',
      campaignTitle: 'La mina',
    });
    expect(dossiers.calls).toEqual([]);
  });

  test('finds the campaign among several, whichever place it holds', async () => {
    const { campaigns, dossiers, id } = world();
    const other = campaigns.seedCampaign('ana', 'La torre');
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), other)).toMatchObject({
      kind: 'ready',
      campaignTitle: 'La torre',
    });
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id)).toMatchObject({
      kind: 'ready',
      campaignTitle: 'La mina',
    });
  });

  test('someone who does not sit at the table finds no campaign', async () => {
    const { campaigns, dossiers, id } = world();
    expect(await openDossier(campaigns.as('eve'), dossiers.as('eve'), id)).toEqual({
      kind: 'campaign_error',
      error: 'forbidden',
    });
  });

  test('a campaign list that fails says why', async () => {
    const { campaigns, dossiers, id } = world({ campaignFails: 'network' });
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id)).toEqual({
      kind: 'campaign_error',
      error: 'network',
    });
  });

  test('a dossier that fails to load says why', async () => {
    const { campaigns, dossiers, id } = world({ dossierFails: 'unknown' });
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id)).toEqual({
      kind: 'dossier_error',
      error: 'unknown',
    });
  });
});

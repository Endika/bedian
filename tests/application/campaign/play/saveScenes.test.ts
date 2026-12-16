import { expect, test } from 'vitest';
import { dossierErrorMessage } from '../../../../src/application/campaign/dossier/dossierMessages';
import { saveScenes } from '../../../../src/application/campaign/play/saveScenes';
import { makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../../fakes/fakeDossiers';

test('answers the new version when it is saved', async () => {
  const campaigns = createFakeCampaignStore();
  const campaignId = campaigns.seedCampaign('ana', 'La mina');
  const dossiers = createFakeDossierStore({ campaigns }).as('ana');
  expect(await saveScenes(dossiers, campaignId, makeDossier(), 0)).toStrictEqual({
    ok: true,
    version: 1,
  });
});

test('says why in words when the dossier is refused', async () => {
  const campaigns = createFakeCampaignStore();
  const campaignId = campaigns.seedCampaign('ana', 'La mina');
  const dossiers = createFakeDossierStore({ campaigns }).as('ana');
  expect(await saveScenes(dossiers, campaignId, makeDossier(), 4)).toStrictEqual({
    ok: false,
    message: dossierErrorMessage('conflict'),
  });
});

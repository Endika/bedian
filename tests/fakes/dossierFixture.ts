import { createSupabaseDossiers } from '../../src/infrastructure/supabase/supabaseDossiers';
import type { DossierFixture } from '../application/campaign/dossier/DossierRepository.contract';
import { dossiersApiOverStore } from './dossiersApiOverStore';
import { createFakeCampaignStore, type FakeCampaignStore } from './fakeCampaigns';
import { createFakeDossierStore, type FakeDossierStore } from './fakeDossiers';

const START = Date.parse('2026-12-14T10:00:00.000Z');

export function makeDossierFixture(wrap?: 'adapter'): DossierFixture & {
  campaigns: FakeCampaignStore;
  store: FakeDossierStore;
} {
  const campaigns = createFakeCampaignStore();
  let tick = 0;
  const store = createFakeDossierStore({ campaigns, now: () => START + 1000 * tick++ });
  return {
    campaigns,
    store,
    as: (userId) =>
      wrap === 'adapter'
        ? createSupabaseDossiers(dossiersApiOverStore(store, userId))
        : store.as(userId),
    campaign: (ownerId) => campaigns.seedCampaign(ownerId, 'La mina'),
    addPlayer: (campaignId, userId) => campaigns.addPlayer(campaignId, userId),
  };
}

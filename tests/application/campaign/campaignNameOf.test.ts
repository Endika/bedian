import { expect, test } from 'vitest';
import { campaignNameOf } from '../../../src/application/campaign/homebrewTable';
import type { Services } from '../../../src/application/services';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';

test('the name of a campaign is that of the one asked for, and none when it is not listed', async () => {
  const store = createFakeCampaignStore();
  store.seedCampaign('ana', 'La mina');
  const id = store.seedCampaign('ana', 'La cripta');
  const services = { campaigns: store.as('ana') } as unknown as Services;
  expect(await campaignNameOf(services, id)).toBe('La cripta');
  expect(await campaignNameOf(services, 'other')).toBeNull();
});

import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import type { CampaignAccess } from '../../../src/application/campaign/CampaignAccess';
import type { Services } from '../../../src/application/services';
import { useSandbox } from '../../../src/ui/campaign/useSandbox';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';

afterEach(cleanup);

function Probe() {
  const { campaignId, error } = useSandbox();
  return <p>{`${campaignId ?? 'none'}|${error ?? 'none'}`}</p>;
}

const show = (campaigns: CampaignAccess) =>
  render(
    <ServicesProvider services={{ campaigns } as unknown as Services}>
      <Probe />
    </ServicesProvider>,
  );

test('gives the id of the sandbox once opened', async () => {
  show(createFakeCampaignStore().as('ana'));
  expect(await screen.findByText(/^0{8}-0000-4000-8000-\d+\|none$/)).toBeTruthy();
});

test('gives the message of a failure', async () => {
  show(createFakeCampaignStore({ failWith: 'network' }).as('ana'));
  expect((await screen.findByText(/^none\|Los cuervos/)).textContent).toMatch(/cuervos/);
});

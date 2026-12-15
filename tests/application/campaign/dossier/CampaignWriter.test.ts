import { describe, expect, test } from 'vitest';
import { createSupabaseCampaignWriter } from '../../../../src/infrastructure/supabase/supabaseCampaignWriter';
import { makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeWriterStore } from '../../../fakes/fakeCampaignWriter';
import { makeServerWriterFixture } from '../../../fakes/writerApiOverServer';
import { describeCampaignWriter, type WriterFixture } from './CampaignWriter.contract';

function makeFakeFixture(): WriterFixture {
  const campaigns = createFakeCampaignStore();
  const store = createFakeWriterStore({ campaigns });
  return {
    as: store.as,
    campaign: (ownerId) => campaigns.seedCampaign(ownerId, 'La mina'),
    addPlayer: (campaignId, userId) => campaigns.addPlayer(campaignId, userId),
    willDraft: store.willDraft,
    willFail: store.willFail,
  };
}

describeCampaignWriter('the in-memory fake', makeFakeFixture);
describeCampaignWriter('the Supabase adapter over the function', () =>
  makeServerWriterFixture(createSupabaseCampaignWriter),
);

describe('the fake store', () => {
  test('records every request with who made it, the failed ones too', async () => {
    const campaigns = createFakeCampaignStore();
    const store = createFakeWriterStore({ campaigns });
    const campaignId = campaigns.seedCampaign('ana', 'La mina');
    const request = {
      campaignId,
      request: 'Un pantano.',
      players: { count: 1, levels: [1] },
    } as const;
    store.willFail('timeout');
    await store.as('ana').draft(request);
    await store.as('ben').draft(request);
    expect(store.requests).toStrictEqual([
      { userId: 'ana', request },
      { userId: 'ben', request },
    ]);
  });

  test('hands out a copy of the dossier, so a change to it is not a change to the script', async () => {
    const campaigns = createFakeCampaignStore();
    const store = createFakeWriterStore({ campaigns });
    const campaignId = campaigns.seedCampaign('ana', 'La mina');
    const request = {
      campaignId,
      request: 'Un pantano.',
      players: { count: 1, levels: [1] },
    } as const;
    const scripted = makeDossier();
    store.willDraft(scripted);
    const handedOut = await store.as('ana').draft(request);
    if (handedOut.ok) (handedOut.value as { title: string }).title = 'cambiado';
    expect(scripted.title).toBe('La mina perdida');
  });
});

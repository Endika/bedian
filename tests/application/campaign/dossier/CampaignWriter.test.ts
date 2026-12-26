import { describe, expect, test } from 'vitest';
import { createSupabaseCampaignWriter } from '../../../../src/infrastructure/supabase/supabaseCampaignWriter';
import { makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeWriterStore } from '../../../fakes/fakeCampaignWriter';
import { makeServerWriterFixture } from '../../../fakes/writerApiOverServer';
import { mapOf } from '../../board/generated/generatedMapFixtures';
import {
  describeCampaignWriter,
  describeMapWriter,
  type WriterFixture,
} from './CampaignWriter.contract';

function makeFakeFixture(): WriterFixture {
  const campaigns = createFakeCampaignStore();
  const store = createFakeWriterStore({ campaigns });
  return {
    as: store.as,
    campaign: (ownerId) => campaigns.seedCampaign(ownerId, 'La mina'),
    addPlayer: (campaignId, userId) => campaigns.addPlayer(campaignId, userId),
    willDraft: store.willDraft,
    willDraftMap: (...plans) => store.willDraftMap(...plans.map((plan) => mapOf(plan))),
    willFail: store.willFail,
  };
}

describeCampaignWriter('the in-memory fake', makeFakeFixture);
describeCampaignWriter('the Supabase adapter over the function', () =>
  makeServerWriterFixture(createSupabaseCampaignWriter),
);
describeMapWriter('the in-memory fake', makeFakeFixture);
describeMapWriter('the Supabase adapter over the function', () =>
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

describe('the fake store, drawing maps', () => {
  const setup = () => {
    const campaigns = createFakeCampaignStore();
    const store = createFakeWriterStore({ campaigns });
    return { store, campaignId: campaigns.seedCampaign('ana', 'La mina') };
  };

  test('records every request for a map with who made it, the failed ones too', async () => {
    const { store, campaignId } = setup();
    const request = { campaignId, request: 'Una cripta.', secrets: false, arriving: false };
    store.willFail('timeout');
    await store.as('ana').draftMap(request);
    await store.as('ben').draftMap(request);
    expect(store.mapRequests).toStrictEqual([
      { userId: 'ana', request },
      { userId: 'ben', request },
    ]);
    expect(store.requests).toStrictEqual([]);
  });

  test('hands out a copy of the map, so a change to it is not a change to the script', async () => {
    const { store, campaignId } = setup();
    const scripted = mapOf();
    store.willDraftMap(scripted);
    const handedOut = await store
      .as('ana')
      .draftMap({ campaignId, request: 'Una cripta.', secrets: false, arriving: false });
    if (handedOut.ok) (handedOut.value as { name: string }).name = 'cambiado';
    expect(scripted.name).toBe('Cripta del pantano');
  });
});

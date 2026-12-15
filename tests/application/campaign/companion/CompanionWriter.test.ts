import { describe, expect, test } from 'vitest';
import { createSupabaseCompanionWriter } from '../../../../src/infrastructure/supabase/supabaseCompanionWriter';
import { makeServerCompanionFixture } from '../../../fakes/companionApiOverServer';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeCompanionStore } from '../../../fakes/fakeCompanionWriter';
import { type CompanionFixture, describeCompanionWriter } from './CompanionWriter.contract';
import { companionFrom, makeCompanion, RAW_ROGUE } from './companionFixtures';

function makeFakeFixture(): CompanionFixture {
  const campaigns = createFakeCampaignStore();
  const store = createFakeCompanionStore({ campaigns });
  return {
    as: store.as,
    campaign: (ownerId) => campaigns.seedCampaign(ownerId, 'La mina'),
    addPlayer: (campaignId, userId) => campaigns.addPlayer(campaignId, userId),
    willDraft: (who) => {
      if (who === 'rogue') store.willDraft(companionFrom(RAW_ROGUE, 1));
    },
    willFail: store.willFail,
  };
}

describeCompanionWriter('the in-memory fake', makeFakeFixture);
describeCompanionWriter('the Supabase adapter over the function', () =>
  makeServerCompanionFixture(createSupabaseCompanionWriter),
);

describe('the fake store', () => {
  const setup = () => {
    const campaigns = createFakeCampaignStore();
    const store = createFakeCompanionStore({ campaigns });
    return { campaigns, store, campaignId: campaigns.seedCampaign('ana', 'La mina') };
  };

  test('records every draft with who asked for it, the failed ones too', async () => {
    const { store, campaignId } = setup();
    const request = { campaignId, concept: 'Una clériga.', level: 3 };
    store.willFail('timeout');
    await store.as('ana').draft(request);
    await store.as('ben').draft(request);
    expect(store.requests).toStrictEqual([
      { userId: 'ana', request },
      { userId: 'ben', request },
    ]);
  });

  test('hands out a copy of the companion, so a change to it is not a change to the script', async () => {
    const { store, campaignId } = setup();
    const scripted = makeCompanion();
    store.willDraft(scripted);
    const handedOut = await store
      .as('ana')
      .draft({ campaignId, concept: 'Una clériga.', level: 3 });
    if (handedOut.ok) (handedOut.value.character as { name: string }).name = 'cambiado';
    expect(scripted.character.name).toBe('Brunilda');
  });

  test('records the companions saved, a copy of each, and counts the seats of each table', async () => {
    const { campaigns, store, campaignId } = setup();
    const other = campaigns.seedCampaign('ana', 'Otra');
    const companion = makeCompanion();
    const first = await store.as('ana').save(campaignId, companion);
    const second = await store.as('ana').save(other, companion);
    expect([first, second]).toStrictEqual([
      { ok: true, value: { seatId: 'seat-1', characterId: companion.character.id } },
      { ok: true, value: { seatId: 'seat-2', characterId: companion.character.id } },
    ]);
    expect(store.saved).toStrictEqual([
      { userId: 'ana', campaignId, companion },
      { userId: 'ana', campaignId: other, companion },
    ]);
    expect(store.saved[0]?.companion).not.toBe(companion);
  });
});

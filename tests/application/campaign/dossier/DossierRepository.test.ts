import { describe, expect, test } from 'vitest';
import { makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';
import { makeDossierFixture } from '../../../fakes/dossierFixture';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../../fakes/fakeDossiers';
import { describeDossierRepository } from './DossierRepository.contract';

describeDossierRepository('the in-memory fake', () => makeDossierFixture());
describeDossierRepository('the Supabase adapter over the fake store', () =>
  makeDossierFixture('adapter'),
);

describe.each([
  ['the in-memory fake', undefined],
  ['the Supabase adapter over the fake store', 'adapter'],
] as const)('%s with a dossier written around the app', (_name, wrap) => {
  const broken = { junk: 1 };

  async function corrupted() {
    const fixture = makeDossierFixture(wrap);
    const campaignId = fixture.campaign('ana');
    const gm = fixture.as('ana');
    await gm.save(campaignId, makeDossier(), 0);
    fixture.store.corrupt(campaignId, broken);
    return { campaignId, gm };
  }

  test('loads its version without a dossier, so it can be written over', async () => {
    const { campaignId, gm } = await corrupted();
    expect(await gm.load(campaignId)).toStrictEqual({
      ok: true,
      value: { dossier: null, version: 1 },
    });
    expect(await gm.save(campaignId, makeDossier({ title: 'Nueva' }), 1)).toStrictEqual({
      ok: true,
      value: 2,
    });
    const loaded = await gm.load(campaignId);
    expect(loaded.ok && loaded.value?.dossier?.title).toBe('Nueva');
  });

  test('is exported as it is stored', async () => {
    const { campaignId, gm } = await corrupted();
    const exported = await gm.exportMine();
    expect(
      exported.ok && exported.value.map((item) => [item.campaignId, item.version, item.dossier]),
    ).toStrictEqual([[campaignId, 1, broken]]);
  });
});

describe('the fake store', () => {
  test('answers every call with the error it was given and records the calls', async () => {
    const store = createFakeDossierStore({
      campaigns: createFakeCampaignStore(),
      failWith: 'network',
    });
    const ana = store.as('ana');
    const failed = { ok: false, error: 'network' };
    expect(await ana.load('c')).toStrictEqual(failed);
    expect(await ana.save('c', makeDossier(), 0)).toStrictEqual(failed);
    expect(await ana.exportMine()).toStrictEqual(failed);
    expect(await ana.currentScene('c')).toStrictEqual(failed);
    expect(await ana.setCurrentScene('c', 's')).toStrictEqual(failed);
    expect(store.calls).toStrictEqual([
      'load:ana',
      'save:ana',
      'exportMine:ana',
      'currentScene:ana',
      'setCurrentScene:ana',
    ]);
    expect(store.stored()).toStrictEqual([]);
  });

  test('uses the real clock when none is given', async () => {
    const campaigns = createFakeCampaignStore();
    const id = campaigns.seedCampaign('ana', 'La mina');
    const store = createFakeDossierStore({ campaigns });
    const before = Date.now();
    await store.as('ana').save(id, makeDossier(), 0);
    const exported = await store.as('ana').exportMine();
    const stamp = exported.ok ? Date.parse(exported.value[0]?.updatedAt ?? '') : 0;
    expect(stamp).toBeGreaterThanOrEqual(before);
    expect(stamp).toBeLessThanOrEqual(Date.now());
    expect(store.stored()).toStrictEqual([id]);
  });

  test('corrupting a campaign without a dossier does nothing', async () => {
    const campaigns = createFakeCampaignStore();
    const id = campaigns.seedCampaign('ana', 'La mina');
    const store = createFakeDossierStore({ campaigns });
    store.corrupt(id, { junk: 1 });
    expect(store.stored()).toStrictEqual([]);
  });
});

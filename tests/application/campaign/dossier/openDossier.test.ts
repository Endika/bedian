import { describe, expect, test } from 'vitest';
import { NO_DOSSIER_VERSION } from '../../../../src/application/campaign/dossier/DossierRepository';
import { openDossier } from '../../../../src/application/campaign/dossier/openDossier';
import { id as itemId, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../../fakes/fakeDossiers';

const none = async () => [];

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
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id, none)).toEqual({
      kind: 'ready',
      campaignTitle: 'La mina',
      stored: null,
      dossier: null,
      version: NO_DOSSIER_VERSION,
      unreadable: false,
      linked: [],
      linkSkipped: null,
      cleaned: [],
    });
  });

  test('a gm with a dossier gets it with its version', async () => {
    const { campaigns, dossiers, id } = world();
    const stored = makeDossier({
      encounters: [{ ...makeDossier().encounters[0]!, where: 'Más allá' }],
    });
    await dossiers.as('ana').save(id, stored, NO_DOSSIER_VERSION);
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id, none)).toEqual({
      kind: 'ready',
      campaignTitle: 'La mina',
      stored,
      dossier: stored,
      version: 1,
      unreadable: false,
      linked: [],
      linkSkipped: null,
      cleaned: [],
    });
  });

  test('a dossier that cannot be read comes empty, with its version, and says so', async () => {
    const { campaigns, dossiers, id } = world();
    await dossiers.as('ana').save(id, makeDossier(), NO_DOSSIER_VERSION);
    dossiers.corrupt(id, 'garbage');
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id, none)).toEqual({
      kind: 'ready',
      campaignTitle: 'La mina',
      stored: null,
      dossier: null,
      version: 1,
      unreadable: true,
      linked: [],
      linkSkipped: null,
      cleaned: [],
    });
  });

  test('a player is told so and the dossier is never asked for', async () => {
    const { campaigns, dossiers, id } = world();
    campaigns.addPlayer(id, 'ben');
    expect(await openDossier(campaigns.as('ben'), dossiers.as('ben'), id, none)).toEqual({
      kind: 'not_gm',
      campaignTitle: 'La mina',
    });
    expect(dossiers.calls).toEqual([]);
  });

  test('finds the campaign among several, whichever place it holds', async () => {
    const { campaigns, dossiers, id } = world();
    const other = campaigns.seedCampaign('ana', 'La torre');
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), other, none)).toMatchObject({
      kind: 'ready',
      campaignTitle: 'La torre',
    });
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id, none)).toMatchObject({
      kind: 'ready',
      campaignTitle: 'La mina',
    });
  });

  test('someone who does not sit at the table finds no campaign', async () => {
    const { campaigns, dossiers, id } = world();
    expect(await openDossier(campaigns.as('eve'), dossiers.as('eve'), id, none)).toEqual({
      kind: 'campaign_error',
      error: 'forbidden',
    });
  });

  test('a campaign list that fails says why', async () => {
    const { campaigns, dossiers, id } = world({ campaignFails: 'network' });
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id, none)).toEqual({
      kind: 'campaign_error',
      error: 'network',
    });
  });

  test('a dossier that fails to load says why', async () => {
    const { campaigns, dossiers, id } = world({ dossierFails: 'unknown' });
    expect(await openDossier(campaigns.as('ana'), dossiers.as('ana'), id, none)).toEqual({
      kind: 'dossier_error',
      error: 'unknown',
    });
  });

  describe('a dossier written before it had links', () => {
    const rats = [{ id: 'giant-rat', name: 'Rata gigante' }];
    const legacy = makeDossier({
      encounters: [{ ...makeDossier().encounters[0]!, foes: '3 × Rata gigante' }],
    });

    async function opened(creatures: () => Promise<typeof rats>) {
      const { campaigns, dossiers, id } = world();
      await dossiers.as('ana').save(id, legacy, NO_DOSSIER_VERSION);
      const result = await openDossier(campaigns.as('ana'), dossiers.as('ana'), id, creatures);
      return { result, dossiers, id };
    }

    test('is opened linked, and nothing is written', async () => {
      const { result, dossiers, id } = await opened(async () => rats);
      expect(result).toMatchObject({
        kind: 'ready',
        version: 1,
        linked: ['encounters[0].placeId', 'encounters[0].foeList'],
        linkSkipped: null,
        stored: legacy,
        dossier: {
          encounters: [{ placeId: itemId(2), foeList: [{ monsterId: 'giant-rat', count: 3 }] }],
        },
      });
      expect(await dossiers.as('ana').load(id)).toEqual({
        ok: true,
        value: { dossier: legacy, version: 1 },
      });
    });

    test('one whose links were to places that are gone is not linked again, and says what went', async () => {
      const { campaigns, dossiers, id } = world();
      const dangling = JSON.parse(JSON.stringify(legacy));
      dangling.encounters[0].placeId = itemId(77);
      await dossiers.as('ana').save(id, legacy, NO_DOSSIER_VERSION);
      dossiers.corrupt(id, dangling);
      const result = await openDossier(
        campaigns.as('ana'),
        dossiers.as('ana'),
        id,
        async () => rats,
      );
      expect(result).toMatchObject({
        kind: 'ready',
        linked: [],
        linkSkipped: null,
        cleaned: ['encounters[0].placeId'],
        dossier: { encounters: [{ placeId: null, foeList: [] }] },
      });
    });

    test('is opened with the links to places when the creatures cannot be had', async () => {
      const { result } = await opened(() => Promise.reject(new Error('offline')));
      expect(result).toMatchObject({
        linked: ['encounters[0].placeId'],
        dossier: { encounters: [{ placeId: itemId(2), foeList: [] }] },
      });
    });
  });
});

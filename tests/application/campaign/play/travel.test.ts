import { describe, expect, test } from 'vitest';
import { monstersOrNone, travel } from '../../../../src/application/campaign/play/travel';
import type { CompendiumRepository } from '../../../../src/application/compendium/CompendiumRepository';
import { openMap } from '../../../domain/board/moveFixtures';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';
import { createFakeBoard } from '../../../fakes/fakeBoard';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../../fakes/fakeDossiers';
import { BOARD, board, boardToken, T1 } from '../../../server/board/boardFixtures';

const CAMPAIGN = board().campaignId;
const MAP = 'e0000000-0000-4000-8000-000000000001';
const monsters = [
  {
    id: 'gul',
    name: 'Gul',
    challengeRating: 1,
    type: 'undead',
    sizes: ['medium'],
    swarmSize: null,
  },
];
const encounter = {
  ...makeDossier().encounters[0]!,
  foeList: [{ monsterId: 'gul', count: 2 }],
};

async function start() {
  const fake = createFakeBoard(
    board({ tokens: [boardToken({ id: T1, x: 0, y: 0 })] }, openMap(12, 10)),
  );
  fake.store.setRole('gm', 'gm');
  fake.library.add('gm', MAP, openMap(12, 10));
  const campaigns = createFakeCampaignStore();
  const dossiers = createFakeDossierStore({ campaigns }).as('gm');
  return { gateway: fake.as('gm'), dossiers, fake };
}

const trip = {
  sceneId: id(10),
  mapId: MAP,
  placeName: 'Cripta',
  encounters: [encounter],
  people: [{ name: 'Odila' }],
};

describe('travelling to a place', () => {
  test('takes the table there and notes the scene, without foes when a person is the game master', async () => {
    const { gateway, dossiers, fake } = await start();
    const outcome = await travel({ board: gateway, dossiers }, CAMPAIGN, trip, {
      gmMode: 'humano',
      monsters,
    });
    expect(outcome.arrival?.created).toBe(true);
    expect(outcome.noted).toBe(false);
    expect(outcome.message).not.toContain('Encuentro');
    expect(fake.store.board.tokens.filter((token) => token.monsterId !== null)).toHaveLength(0);
  });

  test('puts the foes on the new board when the AI runs the table', async () => {
    const { gateway, dossiers, fake } = await start();
    const onFixture = {
      ...gateway,
      viewAs: (request: Parameters<typeof gateway.viewAs>[0]) =>
        gateway.viewAs({ ...request, boardId: BOARD }),
      placeMany: (request: Parameters<typeof gateway.placeMany>[0]) =>
        gateway.placeMany({ ...request, boardId: BOARD }),
    };
    const outcome = await travel({ board: onFixture, dossiers }, CAMPAIGN, trip, {
      gmMode: 'ia',
      monsters,
    });
    expect(outcome.message).toContain('Encuentro preparado: 2 × Gul, ocultos.');
    expect(fake.store.board.tokens.filter((token) => token.monsterId === 'gul')).toHaveLength(2);
    expect(outcome.message).toContain('En el tablero: Odila.');
    expect(fake.store.board.tokens.find((token) => token.label === 'Odila')?.hidden).toBe(true);
  });

  test('puts the people in plain sight on a new board with no foes, when the AI runs the table', async () => {
    const { gateway, dossiers, fake } = await start();
    const onFixture = {
      ...gateway,
      viewAs: (request: Parameters<typeof gateway.viewAs>[0]) =>
        gateway.viewAs({ ...request, boardId: BOARD }),
      placeMany: (request: Parameters<typeof gateway.placeMany>[0]) =>
        gateway.placeMany({ ...request, boardId: BOARD }),
    };
    const outcome = await travel(
      { board: onFixture, dossiers },
      CAMPAIGN,
      { ...trip, encounters: [] },
      { gmMode: 'ia', monsters },
    );
    expect(outcome.message).toContain(' En el tablero: Odila.');
    expect(outcome.message).not.toContain('Encuentro preparado');
    expect(fake.store.board.tokens.find((token) => token.label === 'Odila')).toMatchObject({
      side: 'neutral',
      monsterId: null,
      hidden: false,
    });
  });

  test('puts nothing on the new board of a place with neither foes nor people', async () => {
    const { gateway, dossiers } = await start();
    const alone = { ...trip, encounters: [], people: [] };
    const outcome = await travel({ board: gateway, dossiers }, CAMPAIGN, alone, {
      gmMode: 'ia',
      monsters,
    });
    expect(outcome.message).not.toContain('encuentro');
  });

  test.each(['copiloto'] as const)(
    'puts no foes on the board when the game master is %s',
    async (gmMode) => {
      const { gateway, dossiers } = await start();
      const outcome = await travel({ board: gateway, dossiers }, CAMPAIGN, trip, {
        gmMode,
        monsters,
      });
      const alone = await travel({ board: gateway, dossiers }, CAMPAIGN, trip, {
        gmMode: 'humano',
        monsters,
      });
      expect(outcome.message).toBe(alone.message);
    },
  );

  test('says why when the table cannot go', async () => {
    const { gateway, dossiers } = await start();
    const outcome = await travel(
      { board: gateway, dossiers },
      CAMPAIGN,
      { ...trip, mapId: id(1) },
      {
        gmMode: 'ia',
        monsters,
      },
    );
    expect(outcome.ok).toBe(false);
    expect(outcome.noted).toBe(false);
    expect(outcome.arrival).toBeUndefined();
  });
});

describe('the creatures of the bestiary', () => {
  test('are the entries of the book', async () => {
    const compendium = {
      monsters: async () => ({ entries: monsters }),
    } as unknown as CompendiumRepository;
    expect(await monstersOrNone(compendium)).toStrictEqual(monsters);
  });

  test('are none when the book cannot be had', async () => {
    const compendium = {
      monsters: async () => {
        throw new Error('offline');
      },
    } as unknown as CompendiumRepository;
    expect(await monstersOrNone(compendium)).toStrictEqual([]);
  });
});

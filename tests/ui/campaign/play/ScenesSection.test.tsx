import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type {
  BoardSummary,
  PlaceManyRequest,
} from '../../../../src/application/board/BoardGateway';
import { boardErrorMessage } from '../../../../src/application/board/boardMessages';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { MAP_LIMIT, type MapRepository } from '../../../../src/application/board/MapRepository';
import { mapErrorMessage } from '../../../../src/application/board/messages';
import type {
  CampaignWriter,
  GeneratedMap,
  MapDraftRequest,
  WriterResult,
} from '../../../../src/application/campaign/dossier/CampaignWriter';
import { NO_DOSSIER_VERSION } from '../../../../src/application/campaign/dossier/DossierRepository';
import { dossierErrorMessage } from '../../../../src/application/campaign/dossier/dossierMessages';
import {
  MISSING_MAP_MESSAGE,
  RETRY_SAVE_LABEL,
} from '../../../../src/application/campaign/dossier/placeMapMessages';
import { campaignLoadMessage } from '../../../../src/application/campaign/messages';
import { ENCOUNTER_NOT_HERE_MESSAGE } from '../../../../src/application/campaign/play/encounterMessages';
import {
  groupArrivedMessage,
  IMPROVISED_MADE_MESSAGE,
  IMPROVISED_NAME_MESSAGE,
  NO_DOSSIER_MESSAGE,
  NO_GROUP_MESSAGE,
  NO_SCENES_MESSAGE,
  UNREADABLE_DOSSIER_MESSAGE,
} from '../../../../src/application/campaign/play/playMessages';
import type { BoardToken } from '../../../../src/domain/board/BoardToken';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import { DEFAULT_TABLE_SETTINGS } from '../../../../src/domain/campaign/tableSettings';
import { mapOf, RAW_SECRET_PLAN } from '../../../application/board/generated/generatedMapFixtures';
import { makeDossier as fixture, id } from '../../../domain/campaign/dossier/dossierFixtures';
import { createFakeAuth } from '../../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeCompendium } from '../../../fakes/fakeCompendium';
import { createFakeDossierStore } from '../../../fakes/fakeDossiers';
import { createFakeMapStore } from '../../../fakes/fakeMaps';
import { recordingContext } from '../../maps/fakeContext';
import { renderApp } from '../../renderApp';

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recordingContext() as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  localStorage.clear();
});

const USER = 'user-ana@example.com';
const MAP_A = id(90);
const MAP_B = id(91);
const SCENE_1 = id(10);
const SCENE_2 = id(11);
const SCENE_3 = id(12);

const place = (n: number, name: string, mapId: string | null) => ({
  id: id(n),
  name,
  description: '',
  secret: '',
  mapId,
});

/** Three scenes: the first at a place with a map, the second at one without, the third at none. */
const makeDossier = (overrides: Partial<Dossier> = {}): Dossier =>
  fixture({
    scenes: [
      {
        id: SCENE_1,
        title: 'El puerto',
        summary: 'Gaviotas y sal.',
        placeIds: [id(20)],
        npcIds: [],
        treasureIds: [],
      },
      {
        id: SCENE_2,
        title: 'La cripta',
        summary: 'Huele a humedad.',
        placeIds: [id(21)],
        npcIds: [],
        treasureIds: [],
      },
      { id: SCENE_3, title: 'El puente', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
    ],
    places: [place(20, 'Muelle', MAP_A), place(21, 'Cripta', null)],
    encounters: [{ ...fixture().encounters[0]!, notes: 'Al fondo' }],
    ...overrides,
  });

async function seat() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const store = createFakeCampaignStore();
  const dossierStore = createFakeDossierStore({ campaigns: store });
  const campaignId = store.seedCampaign(USER, 'La mina');
  const maps = createFakeMapStore().as(USER);
  await maps.create({ id: MAP_A, name: 'Puerto viejo', map: blankMap(10, 8) });
  await maps.create({ id: MAP_B, name: 'Bosque', map: blankMap(12, 12) });
  return {
    auth,
    store,
    dossierStore,
    campaignId,
    maps,
    campaigns: store.as(USER),
    dossiers: dossierStore.as(USER),
  };
}

type Seat = Awaited<ReturnType<typeof seat>>;

const OLD_BOARD = 'board-old';
const NEW_BOARD = 'board-new';

/** A table that was on another board with the party on it, a map that has no board yet and a place to make boards. */
function stubBoard(
  boards: BoardSummary[] = [
    { id: OLD_BOARD, name: 'Viejo', version: 1, createdAt: '', active: true },
  ],
) {
  const made: BoardSummary[] = [...boards];
  return {
    listBoards: vi.fn(async () => ({ ok: true as const, value: [...made] })),
    goToMap: vi.fn(async () => ({
      ok: true as const,
      value: { boardId: NEW_BOARD, created: true },
    })),
    activate: vi.fn(async (boardId: string) => ({ ok: true as const, value: { boardId } })),
    viewAs: vi.fn(async () => ({
      ok: true as const,
      value: { version: 2, map: blankMap(10, 8), tokens: [] as BoardToken[] },
    })),
    placeMany: vi.fn(async (_request: PlaceManyRequest) => ({
      ok: true as const,
      value: { version: 3, tokenIds: [], tokens: [] },
    })),
    transfer: vi.fn(async () => ({
      ok: true as const,
      value: { fromBoardId: OLD_BOARD, moved: 2, elsewhere: 0, version: 3 },
    })),
    gather: vi.fn(async (_boardId: string, _version: number) => ({
      ok: true as const,
      value: { placed: 3, version: 3 },
    })),
    create: vi.fn(async ({ mapId, name }: { campaignId: string; mapId: string; name: string }) => {
      const boardId = `board-made-${made.length}`;
      made.push({
        id: boardId,
        name,
        version: 1,
        createdAt: '',
        sourceMapId: mapId,
        active: false,
      });
      return { ok: true as const, value: { boardId, version: 1 } };
    }),
  };
}

type Stub = ReturnType<typeof stubBoard>;

const pathOf = (campaignId: string) => `/bedian/campanas/${campaignId}`;

async function open(
  seated: Seat,
  more: Parameters<typeof renderApp>[1] = {},
  dossier: Dossier | null = makeDossier(),
  board: Stub = stubBoard(),
) {
  if (dossier) await seated.dossiers.save(seated.campaignId, dossier, NO_DOSSIER_VERSION);
  renderApp(pathOf(seated.campaignId), {
    auth: seated.auth,
    campaigns: seated.campaigns,
    dossiers: seated.dossiers,
    maps: seated.maps,
    board: board as never,
    ...more,
  });
  return board;
}

const section = async () => within(await screen.findByRole('region', { name: 'Escenas y mapas' }));
const card = (title: string) =>
  screen.getByRole('heading', { level: 2, name: new RegExp(title) }).closest('li') as HTMLElement;
const cards = async () => {
  await waitFor(() => expect(document.querySelector('ol.play-cards')).not.toBeNull());
  return Array.from(document.querySelectorAll('ol.play-cards > li')) as HTMLElement[];
};
const savedDossier = async (seated: Seat) => {
  const result = await seated.dossiers.load(seated.campaignId);
  if (!result.ok || !result.value?.dossier) throw new Error('no dossier');
  return result.value;
};

describe('access', () => {
  test('signed out, it points at the sign in', async () => {
    renderApp(pathOf('x'));
    expect((await screen.findByRole('link', { name: 'entra primero' })).getAttribute('href')).toBe(
      '/bedian/entrar',
    );
  });

  test('says it is opening while the campaign loads', async () => {
    const seated = await seat();
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: { ...seated.campaigns, listMine: () => new Promise(() => {}) },
    });
    expect((await screen.findByRole('status')).textContent).toBe('Abriendo la campaña…');
  });

  test('a player has no scenes to manage', async () => {
    const seated = await seat();
    seated.store.addPlayer(seated.campaignId, 'user-ben@example.com');
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: seated.store.as('user-ben@example.com'),
      dossiers: seated.dossierStore.as('user-ben@example.com'),
    });
    await screen.findByRole('link', { name: 'Volver a la mesa' });
    expect(screen.queryByRole('region', { name: 'Escenas y mapas' })).toBeNull();
  });

  test('a campaign the person does not sit at says so, with no retry', async () => {
    const seated = await seat();
    renderApp(pathOf('00000000-0000-4000-8000-0000000000ff'), {
      auth: seated.auth,
      campaigns: seated.campaigns,
    });
    expect(await screen.findByText(/no está en tu estantería/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  test('a campaign list that fails offers to try again', async () => {
    const seated = await seat();
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: createFakeCampaignStore({ failWith: 'network' }).as(USER),
    });
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });

  test('a dossier that fails to load says why and tries again', async () => {
    const seated = await seat();
    const failing = createFakeDossierStore({ campaigns: seated.store, failWith: 'network' });
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: seated.campaigns,
      dossiers: failing.as(USER),
    });
    const scenes = await section();
    expect((await scenes.findByRole('alert')).textContent).toContain(
      dossierErrorMessage('network'),
    );
    expect(scenes.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });

  test('a failed read of the campaign says so and tries again', async () => {
    const seated = await seat();
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: { ...seated.campaigns, listMine: () => Promise.reject(new Error('boom')) },
    });
    expect((await screen.findByRole('alert')).textContent).toContain(
      dossierErrorMessage('unknown'),
    );
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });

  test('a person who stopped running the campaign meanwhile is told it is not theirs, with no retry', async () => {
    const seated = await seat();
    let asked = 0;
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: {
        ...seated.campaigns,
        listMine: async () => {
          asked += 1;
          const mine = await seated.campaigns.listMine();
          if (!mine.ok || asked === 1) return mine;
          return {
            ok: true as const,
            value: mine.value.map((summary) =>
              summary.id === seated.campaignId ? { ...summary, role: 'player' as const } : summary,
            ),
          };
        },
      },
    });
    const scenes = await section();
    expect((await scenes.findByRole('alert')).textContent).toContain(
      dossierErrorMessage('forbidden'),
    );
    expect(scenes.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  test.each([
    ['forbidden', false],
    ['network', true],
  ] as const)(
    'a campaign that cannot be read (%s) is told so, and retries only if it may',
    async (error, retry) => {
      const seated = await seat();
      let asked = 0;
      renderApp(pathOf(seated.campaignId), {
        auth: seated.auth,
        campaigns: {
          ...seated.campaigns,
          listMine: async () => {
            asked += 1;
            return asked === 1 ? seated.campaigns.listMine() : { ok: false as const, error };
          },
        },
      });
      const scenes = await section();
      expect((await scenes.findByRole('alert')).textContent).toContain(campaignLoadMessage(error));
      expect(scenes.queryByRole('button', { name: 'Reintentar' }) !== null).toBe(retry);
    },
  );

  test('a read that fails once the dossier is open says so and tries again', async () => {
    const seated = await seat();
    await seated.dossiers.save(seated.campaignId, makeDossier(), NO_DOSSIER_VERSION);
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: { ...seated.campaigns, getSettings: () => Promise.reject(new Error('boom')) },
    });
    const scenes = await section();
    expect((await scenes.findByRole('alert')).textContent).toContain(
      dossierErrorMessage('unknown'),
    );
    expect(scenes.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });

  test('a campaign with no dossier sends the person to write one', async () => {
    const seated = await seat();
    await open(seated, {}, null);
    expect(await (await section()).findByText(NO_DOSSIER_MESSAGE)).toBeTruthy();
  });

  test('a dossier that cannot be read is told so', async () => {
    const seated = await seat();
    await seated.dossiers.save(seated.campaignId, makeDossier(), NO_DOSSIER_VERSION);
    seated.dossierStore.corrupt(seated.campaignId, { junk: 1 });
    await open(seated, {}, null);
    expect((await (await section()).findByRole('alert')).textContent).toContain(
      UNREADABLE_DOSSIER_MESSAGE,
    );
  });
});

describe('the scenes', () => {
  test('are cards in the order of the dossier with their number, title and summary', async () => {
    const seated = await seat();
    await open(seated);
    const items = await cards();
    expect(items).toHaveLength(3);
    expect(items.map((item) => within(item).getByRole('heading').textContent)).toStrictEqual([
      'Escena 1 El puerto',
      'Escena 2 La cripta',
      'Escena 3 El puente',
    ]);
    expect(within(card('El puerto')).getByText('Gaviotas y sal.')).toBeTruthy();
    expect(within(card('El puerto')).getByText('Lugar: Muelle')).toBeTruthy();
    expect(within(card('El puente')).queryByText(/Lugar:/)).toBeNull();
  });

  test('show the picture of the map of the place, and an offer for the ones that have none', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    expect(
      await within(card('El puerto')).findByRole('img', {
        name: 'Vista previa del mapa Puerto viejo',
      }),
    ).toBeTruthy();
    expect(
      within(card('El puerto')).getByRole('button', { name: /^Llevar al grupo aquí/ }),
    ).toBeTruthy();
    expect(within(card('La cripta')).getByText('Este lugar aún no tiene mapa.')).toBeTruthy();
    expect(within(card('El puente')).getByText('Esta escena no tiene lugar ni mapa.')).toBeTruthy();
    for (const title of ['La cripta', 'El puente']) {
      expect(within(card(title)).getByRole('button', { name: /^Generar mapa/ })).toBeTruthy();
      expect(within(card(title)).getByRole('button', { name: /^Mapa básico/ })).toBeTruthy();
      expect(within(card(title)).queryByRole('button', { name: /^Llevar/ })).toBeNull();
    }
  });

  test('say when the map of the place is no longer in the library', async () => {
    const seated = await seat();
    await open(
      seated,
      {},
      makeDossier({ places: [place(20, 'Muelle', id(99)), place(21, 'Cripta', null)] }),
    );
    await cards();
    expect(within(card('El puerto')).getByText(MISSING_MAP_MESSAGE)).toBeTruthy();
    expect(within(card('El puerto')).getByRole('button', { name: /^Generar mapa/ })).toBeTruthy();
  });

  test('mark the one the group is in', async () => {
    const seated = await seat();
    await seated.dossiers.setCurrentScene(seated.campaignId, SCENE_2);
    await open(seated);
    await cards();
    expect(within(card('La cripta')).getByText('El grupo está aquí')).toBeTruthy();
    expect(screen.getAllByText('El grupo está aquí')).toHaveLength(1);
  });

  test('are shown with no mark when the table cannot say where the group is', async () => {
    const seated = await seat();
    await open(seated, {
      dossiers: {
        ...seated.dossiers,
        currentScene: async () => ({ ok: false, error: 'network' }),
      },
    });
    expect(await cards()).toHaveLength(3);
    expect(screen.queryByText('El grupo está aquí')).toBeNull();
  });

  test('are none when the dossier has no scenes', async () => {
    const seated = await seat();
    await open(seated, {}, makeDossier({ scenes: [] }));
    expect(await screen.findByText(NO_SCENES_MESSAGE)).toBeTruthy();
  });

  test('wait for the library, and say when it cannot be read', async () => {
    const seated = await seat();
    const waiting: MapRepository = { ...seated.maps, outline: () => new Promise(() => {}) };
    await open(seated, { maps: waiting });
    expect(await screen.findByText('Abriendo tu mapoteca…')).toBeTruthy();
    cleanup();
    const failing: MapRepository = {
      ...seated.maps,
      outline: async () => ({ ok: false, error: 'network' }),
    };
    await open(seated, { maps: failing });
    expect(await screen.findByText(mapErrorMessage('network'))).toBeTruthy();
  });

  test('the campaign page leads back to the table', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    expect(screen.getByRole('link', { name: 'Volver a la mesa' }).getAttribute('href')).toBe(
      `/bedian/campanas/${seated.campaignId}/mesa`,
    );
  });
});

describe('taking the group to a scene', () => {
  const bringButton = (title: string) =>
    within(card(title)).getByRole('button', { name: /^Llevar al grupo aquí/ }) as HTMLButtonElement;

  async function bring(board: Stub, seated: Seat) {
    await cards();
    await within(card('El puerto')).findByRole('img');
    void board;
    await act(async () => {
      fireEvent.click(bringButton('El puerto'));
    });
    return seated;
  }

  test('goes to the map, moves the party, notes the scene and marks the card', async () => {
    const seated = await seat();
    const board = await open(seated);
    await bring(board, seated);
    await waitFor(() =>
      expect(within(card('El puerto')).getByText('El grupo está aquí')).toBeTruthy(),
    );
    expect(board.goToMap).toHaveBeenCalledWith(seated.campaignId, MAP_A);
    expect(board.viewAs).toHaveBeenCalledWith({ boardId: NEW_BOARD, viewer: 'gm' });
    expect(board.transfer).toHaveBeenCalledWith(NEW_BOARD, 2, OLD_BOARD);
    expect(screen.getByText(groupArrivedMessage(2))).toBeTruthy();
    expect(await seated.dossiers.currentScene(seated.campaignId)).toStrictEqual({
      ok: true,
      value: SCENE_1,
    });
  });

  test('keeps every button off while it waits', async () => {
    const seated = await seat();
    const board = stubBoard();
    let release: () => void = () => {};
    board.goToMap.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ ok: true, value: { boardId: NEW_BOARD, created: true } });
        }),
    );
    await seated.dossiers.save(seated.campaignId, makeDossier(), NO_DOSSIER_VERSION);
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: seated.campaigns,
      dossiers: seated.dossiers,
      maps: seated.maps,
      board: board as never,
    });
    await cards();
    await within(card('El puerto')).findByRole('img');
    fireEvent.click(bringButton('El puerto'));
    await within(card('El puerto')).findByRole('button', { name: /^Llevando…/ });
    const buttons = [
      ...document.querySelectorAll<HTMLButtonElement>('.play-cards button'),
      screen.getByRole('button', { name: 'Preparar escena' }) as HTMLButtonElement,
    ];
    expect(buttons.length).toBeGreaterThan(3);
    expect(buttons.every((button) => button.disabled)).toBe(true);
    fireEvent.click(within(card('El puerto')).getByRole('button', { name: /^Llevando…/ }));
    await act(async () => release());
    await waitFor(() =>
      expect(bringButton('El puerto').textContent).toMatch(/^Llevar al grupo aquí/),
    );
    expect(board.goToMap).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(bringButton('El puerto').disabled).toBe(false));
  });

  test('keeps the focus on the button once it works again', async () => {
    const seated = await seat();
    const board = await open(seated);
    await bring(board, seated);
    await waitFor(() => expect(document.activeElement).toBe(bringButton('El puerto')));
    expect(bringButton('El puerto').disabled).toBe(false);
  });

  test('names each button after its scene for a screen reader, with the visible words first', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    await within(card('El puerto')).findByRole('img');
    expect(bringButton('El puerto').textContent).toBe(
      'Llevar al grupo aquí de la escena 1: El puerto',
    );
    expect(bringButton('El puerto').hasAttribute('aria-label')).toBe(false);
  });

  test('does not mark the scene when it could not be noted, and says so', async () => {
    const seated = await seat();
    const noting = {
      ...seated.dossiers,
      setCurrentScene: async () => ({ ok: false as const, error: 'network' as const }),
    };
    const board = await open(seated, { dossiers: noting as never });
    await bring(board, seated);
    expect(await screen.findByText(/No hemos podido apuntarla/)).toBeTruthy();
    expect(screen.queryByText('El grupo está aquí')).toBeNull();
  });

  test('brings the cast onto the board when no board held a party', async () => {
    const seated = await seat();
    const board = stubBoard();
    board.transfer.mockResolvedValue({ ok: false, error: 'no_party' } as never);
    await seated.dossiers.save(seated.campaignId, makeDossier(), NO_DOSSIER_VERSION);
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: seated.campaigns,
      dossiers: seated.dossiers,
      maps: seated.maps,
      board: board as never,
    });
    await bring(board, seated);
    expect(await screen.findByText(groupArrivedMessage(3))).toBeTruthy();
    expect(board.gather).toHaveBeenCalledWith(NEW_BOARD, 2);
    expect(within(card('El puerto')).getByText('El grupo está aquí')).toBeTruthy();
  });

  test('says there was no group to bring when no board held one and nobody is in the cast', async () => {
    const seated = await seat();
    const board = stubBoard();
    board.transfer.mockResolvedValue({ ok: false, error: 'no_party' } as never);
    board.gather.mockResolvedValue({ ok: false, error: 'nobody_to_gather' } as never);
    await seated.dossiers.save(seated.campaignId, makeDossier(), NO_DOSSIER_VERSION);
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: seated.campaigns,
      dossiers: seated.dossiers,
      maps: seated.maps,
      board: board as never,
    });
    await bring(board, seated);
    expect(await screen.findByText(NO_GROUP_MESSAGE)).toBeTruthy();
    expect(within(card('El puerto')).getByText('El grupo está aquí')).toBeTruthy();
  });

  test('says why when the table cannot go, and marks nothing', async () => {
    const seated = await seat();
    const board = stubBoard();
    board.goToMap.mockResolvedValue({ ok: false, error: 'map_not_found' } as never);
    await seated.dossiers.save(seated.campaignId, makeDossier(), NO_DOSSIER_VERSION);
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: seated.campaigns,
      dossiers: seated.dossiers,
      maps: seated.maps,
      board: board as never,
    });
    await bring(board, seated);
    expect(await screen.findByText(/Ese mapa ya no está en tu biblioteca/)).toBeTruthy();
    expect(screen.queryByText('El grupo está aquí')).toBeNull();
  });
});

describe('giving a scene a map', () => {
  type Pending = { request: MapDraftRequest; answer(result: WriterResult<GeneratedMap>): void };

  function mapWriter() {
    const pending: Pending[] = [];
    const writer: CampaignWriter = {
      draft: () => Promise.reject(new Error('the play screen never asks for a dossier')),
      draftMap: (request) =>
        new Promise((resolve) => {
          pending.push({ request, answer: resolve });
        }),
    };
    return { writer, pending };
  }

  const answer = (call: Pending, result: WriterResult<GeneratedMap>) =>
    act(async () => {
      call.answer(result);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

  test('a basic map is made in the library and linked to the place of the scene', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Mapa básico/ }));
    expect(
      await within(card('La cripta')).findByRole('button', { name: /^Llevar al grupo aquí/ }),
    ).toBeTruthy();
    const listed = await seated.maps.list();
    const made = listed.ok ? listed.value.maps.find((map) => map.name === 'Cripta') : undefined;
    expect([made?.width, made?.height]).toStrictEqual([20, 15]);
    expect((await savedDossier(seated)).dossier?.places[1]?.mapId).toBe(made?.id);
  });

  test('a basic map for a scene with no place makes the place, named after its position and never its title', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    fireEvent.click(within(card('El puente')).getByRole('button', { name: /^Mapa básico/ }));
    await within(card('El puente')).findByRole('button', { name: /^Llevar al grupo aquí/ });
    const { dossier } = await savedDossier(seated);
    const scene = dossier?.scenes[2];
    const made = dossier?.places.find((candidate) => candidate.id === scene?.placeIds[0]);
    expect(made?.name).toBe('Escena 3');
    expect(made?.mapId).not.toBeNull();
    const listed = await seated.maps.list();
    expect(listed.ok && listed.value.maps.map((map) => map.name)).toContain('Escena 3');
    expect(listed.ok && listed.value.maps.map((map) => map.name)).not.toContain('El puente');
  });

  test('no basic map is made when the library is full', async () => {
    const seated = await seat();
    for (let n = 0; n < MAP_LIMIT; n++) {
      await seated.maps.create({
        id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        name: `Mapa ${n}`,
        map: blankMap(5, 5),
      });
    }
    await open(seated);
    await cards();
    fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Mapa básico/ }));
    expect(await screen.findByText(mapErrorMessage('too_many'))).toBeTruthy();
    expect((await savedDossier(seated)).dossier?.places[1]?.mapId).toBeNull();
  });

  test('says why when the basic map cannot be kept', async () => {
    const seated = await seat();
    const failing: MapRepository = {
      ...seated.maps,
      create: async () => ({ ok: false, error: 'network' }),
    };
    await open(seated, { maps: failing });
    await cards();
    fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Mapa básico/ }));
    expect(await screen.findByText(mapErrorMessage('network'))).toBeTruthy();
    expect((await savedDossier(seated)).dossier?.places[1]?.mapId).toBeNull();
  });

  test('tells the dossier changed elsewhere instead of overwriting it', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    await seated.dossiers.save(seated.campaignId, makeDossier({ title: 'Cambiado' }), 1);
    fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Mapa básico/ }));
    expect(await screen.findByText(dossierErrorMessage('conflict'))).toBeTruthy();
    expect((await savedDossier(seated)).dossier?.title).toBe('Cambiado');
    const listed = await seated.maps.list();
    expect(listed.ok && listed.value.maps.map((map) => map.name)).toStrictEqual([
      'Bosque',
      'Puerto viejo',
    ]);
    expect(within(card('La cripta')).queryByRole('button', { name: /^Llevar/ })).toBeNull();
  });

  test('keeps the drawn map in the library and says so when the dossier changed meanwhile', async () => {
    const seated = await seat();
    const { writer, pending } = mapWriter();
    await open(seated, { writer });
    await cards();
    generate('La cripta');
    await waitFor(() => expect(pending).toHaveLength(1));
    await seated.dossiers.save(seated.campaignId, makeDossier({ title: 'Cambiado' }), 1);
    await answer(pending[0] as Pending, { ok: true, value: mapOf() });
    expect(await screen.findByText(dossierErrorMessage('conflict'))).toBeTruthy();
    expect(within(card('La cripta')).queryByRole('button', { name: /^Llevar/ })).toBeNull();
    const listed = await seated.maps.list();
    expect(listed.ok && listed.value.maps).toHaveLength(3);
  });

  test('keeps a blank map it cannot take back, rather than claiming it is gone', async () => {
    const seated = await seat();
    const stuck: MapRepository = {
      ...seated.maps,
      delete: async () => ({ ok: false, error: 'network' }),
    };
    await open(seated, { maps: stuck });
    await cards();
    await seated.dossiers.save(seated.campaignId, makeDossier({ title: 'Cambiado' }), 1);
    fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Mapa básico/ }));
    expect(await screen.findByText(dossierErrorMessage('conflict'))).toBeTruthy();
    const listed = await seated.maps.list();
    expect(listed.ok && listed.value.maps).toHaveLength(3);
  });

  test('makes no map at all for a dossier that could not keep one more place', async () => {
    const seated = await seat();
    const crowded = makeDossier({
      places: Array.from({ length: 40 }, (_, n) => place(100 + n, `Lugar ${n}`, null)),
      scenes: [
        { id: SCENE_1, title: 'El puente', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
      ],
    });
    const create = vi.fn(seated.maps.create);
    await open(seated, { maps: { ...seated.maps, create } }, crowded);
    await cards();
    fireEvent.click(within(card('El puente')).getByRole('button', { name: /^Mapa básico/ }));
    expect(await screen.findByText(dossierErrorMessage('invalid'))).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  test('asks nothing of the AI for a dossier that could not keep one more place', async () => {
    const seated = await seat();
    const { writer, pending } = mapWriter();
    const crowded = makeDossier({
      places: Array.from({ length: 40 }, (_, n) => place(100 + n, `Lugar ${n}`, null)),
      scenes: [
        { id: SCENE_1, title: 'El puente', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
      ],
    });
    await open(seated, { writer }, crowded);
    await cards();
    fireEvent.click(within(card('El puente')).getByRole('button', { name: /^Generar mapa/ }));
    fireEvent.input(screen.getByLabelText('Qué debe dibujar la IA'), {
      target: { value: 'Un puente' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Dibujar mapa' }));
    expect(await screen.findByText(dossierErrorMessage('invalid'))).toBeTruthy();
    expect(pending).toHaveLength(0);
  });

  const generate = (title: string, text?: string) => {
    fireEvent.click(within(card(title)).getByRole('button', { name: /^Generar mapa/ }));
    const field = screen.getByLabelText('Qué debe dibujar la IA') as HTMLTextAreaElement;
    if (text !== undefined) fireEvent.input(field, { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: 'Dibujar mapa' }));
    return field;
  };

  test('the AI draws what the game master read and agreed to, which starts as the place and never as the summary', async () => {
    const seated = await seat();
    const { writer, pending } = mapWriter();
    await open(seated, { writer });
    await cards();
    const button = () =>
      within(card('La cripta')).getByRole('button', { name: /^Dibujando…/ }) as HTMLButtonElement;
    fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Generar mapa/ }));
    const field = screen.getByLabelText('Qué debe dibujar la IA') as HTMLTextAreaElement;
    expect(field.value).toBe('Cripta');
    fireEvent.click(screen.getByRole('button', { name: 'Dibujar mapa' }));
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(pending[0]?.request.request).toBe('Cripta');
    expect(JSON.stringify(pending[0]?.request)).not.toContain('humedad');
    expect(button().disabled).toBe(true);
    expect(within(card('El puerto')).getByRole('button', { name: /^Llevar/ })).toHaveProperty(
      'disabled',
      true,
    );
    await answer(pending[0] as Pending, { ok: true, value: mapOf() });
    expect(
      await within(card('La cripta')).findByRole('button', { name: /^Llevar al grupo aquí/ }),
    ).toBeTruthy();
    const mapId = (await savedDossier(seated)).dossier?.places[1]?.mapId;
    const listed = await seated.maps.list();
    expect(listed.ok && listed.value.maps.some((map) => map.id === mapId)).toBe(true);
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(card('La cripta')).getByRole('button', { name: /^Llevar al grupo aquí/ }),
      ),
    );
  });

  describe('with traps and secrets', () => {
    const open_ = async () => {
      const seated = await seat();
      const { writer, pending } = mapWriter();
      await open(seated, { writer });
      await cards();
      fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Generar mapa/ }));
      return { pending };
    };
    const secretsBox = () => screen.getByRole('checkbox', { name: 'Con trampas y secretos' });
    const draw = () => fireEvent.click(screen.getByRole('button', { name: 'Dibujar mapa' }));

    test('the box is off, and the map is asked for without them', async () => {
      const { pending } = await open_();
      expect((secretsBox() as HTMLInputElement).checked).toBe(false);
      draw();
      await waitFor(() => expect(pending).toHaveLength(1));
      expect(pending[0]?.request.secrets).toBe(false);
      await answer(pending[0] as Pending, { ok: true, value: mapOf() });
      await within(card('La cripta')).findByRole('button', { name: /^Llevar al grupo aquí/ });
      expect(screen.queryByText(/trampa/)).toBeNull();
    });

    test('the box on asks for them, and the screen says how many there are when it ends', async () => {
      const { pending } = await open_();
      fireEvent.click(secretsBox());
      draw();
      await waitFor(() => expect(pending).toHaveLength(1));
      expect(pending[0]?.request.secrets).toBe(true);
      await answer(pending[0] as Pending, { ok: true, value: mapOf(RAW_SECRET_PLAN, true) });
      const note = await screen.findByText('El mapa tiene 3 trampas y secretos escondidos.');
      expect(note.getAttribute('role')).toBe('status');
      expect(document.body.textContent).not.toContain('Un hilo');
      expect(document.body.textContent).not.toContain('Puerta secreta');
    });

    test('says that there are none when it was asked for them and the AI hid nothing', async () => {
      const { pending } = await open_();
      fireEvent.click(secretsBox());
      draw();
      await waitFor(() => expect(pending).toHaveLength(1));
      await answer(pending[0] as Pending, { ok: true, value: mapOf() });
      expect(
        await screen.findByText('La IA no ha escondido trampas ni secretos en este mapa.'),
      ).toBeTruthy();
    });

    test('the box starts off again every time the form opens', async () => {
      await open_();
      fireEvent.click(secretsBox());
      expect((secretsBox() as HTMLInputElement).checked).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
      fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Generar mapa/ }));
      expect((secretsBox() as HTMLInputElement).checked).toBe(false);
    });
  });

  test('a place with a description starts the prompt with it', async () => {
    const seated = await seat();
    await open(
      seated,
      {},
      makeDossier({
        places: [
          place(20, 'Muelle', MAP_A),
          { ...place(21, 'Cripta', null), description: 'Un pasillo de piedra.' },
        ],
      }),
    );
    await cards();
    fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Generar mapa/ }));
    expect((screen.getByLabelText('Qué debe dibujar la IA') as HTMLTextAreaElement).value).toBe(
      'Cripta: Un pasillo de piedra.',
    );
  });

  test('a scene with no place has an empty prompt to fill in, and nothing is drawn without one', async () => {
    const seated = await seat();
    const { writer, pending } = mapWriter();
    await open(seated, { writer });
    await cards();
    fireEvent.click(within(card('El puente')).getByRole('button', { name: /^Generar mapa/ }));
    const field = screen.getByLabelText('Qué debe dibujar la IA') as HTMLTextAreaElement;
    expect(field.value).toBe('');
    expect(
      (screen.getByRole('button', { name: 'Dibujar mapa' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.submit(field.closest('form') as HTMLFormElement);
    expect(pending).toHaveLength(0);
    fireEvent.input(field, { target: { value: '  Un puente de cuerda  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Dibujar mapa' }));
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(pending[0]?.request.request).toBe('Un puente de cuerda');
    await answer(pending[0] as Pending, { ok: true, value: mapOf() });
    await within(card('El puente')).findByRole('button', { name: /^Llevar al grupo aquí/ });
    const { dossier } = await savedDossier(seated);
    expect(dossier?.places).toHaveLength(3);
    expect(dossier?.places[2]?.name).toBe('Escena 3');
  });

  test('the prompt can be given up, and nothing is asked', async () => {
    const seated = await seat();
    const { writer, pending } = mapWriter();
    await open(seated, { writer });
    await cards();
    fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Generar mapa/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Qué debe dibujar la IA')).toBeNull();
    expect(pending).toHaveLength(0);
  });

  test('a drawn map that could not be kept is kept on retry, and linked then', async () => {
    const seated = await seat();
    let failing = true;
    const flaky: MapRepository = {
      ...seated.maps,
      create: (draft) =>
        failing ? Promise.resolve({ ok: false, error: 'network' }) : seated.maps.create(draft),
    };
    const { writer, pending } = mapWriter();
    await open(seated, { writer, maps: flaky });
    await cards();
    generate('La cripta');
    await waitFor(() => expect(pending).toHaveLength(1));
    await answer(pending[0] as Pending, { ok: true, value: mapOf() });
    failing = false;
    fireEvent.click(await screen.findByRole('button', { name: RETRY_SAVE_LABEL }));
    await within(card('La cripta')).findByRole('button', { name: /^Llevar al grupo aquí/ });
    expect((await savedDossier(seated)).dossier?.places[1]?.mapId).not.toBeNull();
  });

  test('a failed drawing says so and the buttons come back', async () => {
    const seated = await seat();
    const { writer, pending } = mapWriter();
    await open(seated, { writer });
    await cards();
    generate('La cripta');
    await waitFor(() => expect(pending).toHaveLength(1));
    await answer(pending[0] as Pending, { ok: false, error: 'unavailable' } as never);
    expect(await (await section()).findByRole('alert')).toBeTruthy();
    expect(
      (
        within(card('La cripta')).getByRole('button', {
          name: /^Generar mapa/,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });
});

describe('preparing the encounter of a place', () => {
  const FOES_AT_THE_PIER = {
    id: id(30),
    title: 'Emboscada',
    foes: '',
    notes: '',
    placeId: id(20),
    foeList: [{ monsterId: 'goblin', count: 2 }],
  };
  const withEncounters = (...encounters: Dossier['encounters']) =>
    makeDossier({ encounters: [...encounters] });
  const onThePierBoard = () =>
    stubBoard([
      {
        id: NEW_BOARD,
        name: 'Muelle',
        version: 2,
        createdAt: '',
        sourceMapId: MAP_A,
        active: true,
      },
    ]);
  const prepareButton = (title: string) =>
    within(card('El puerto')).getByRole('button', {
      name: new RegExp(`^Preparar el encuentro: ${title}`),
    }) as HTMLButtonElement;

  async function openAtThePier(dossier: Dossier, board: Stub = onThePierBoard()) {
    const seated = await seat();
    await seated.dossiers.save(seated.campaignId, dossier, NO_DOSSIER_VERSION);
    await seated.dossiers.setCurrentScene(seated.campaignId, SCENE_1);
    await open(seated, {}, null, board);
    await cards();
    await within(card('El puerto')).findByRole('img');
    return { seated, board };
  }

  test('puts the foes of the encounter on the board of the place, hidden, and says so', async () => {
    const { board } = await openAtThePier(withEncounters(FOES_AT_THE_PIER));
    await act(async () => {
      fireEvent.click(prepareButton('Emboscada'));
    });
    expect(await screen.findByText('Encuentro preparado: 2 × Goblin, ocultos.')).toBeTruthy();
    const request = board.placeMany.mock.calls[0]?.[0];
    expect(request?.boardId).toBe(NEW_BOARD);
    expect(request?.version).toBe(2);
    expect(
      request?.tokens.map((token) => ({
        label: 'label' in token ? token.label : '',
        hidden: 'hidden' in token ? token.hidden : null,
      })),
    ).toStrictEqual([
      { label: 'Goblin 1', hidden: true },
      { label: 'Goblin 2', hidden: true },
    ]);
  });

  test('is offered for every encounter of the place that names foes, and for no other', async () => {
    await openAtThePier(
      withEncounters(
        FOES_AT_THE_PIER,
        {
          ...FOES_AT_THE_PIER,
          id: id(31),
          title: 'Abismo',
          foeList: [{ monsterId: 'aboleth', count: 1 }],
        },
        { ...FOES_AT_THE_PIER, id: id(32), title: 'Sin enemigos', foeList: [] },
        { ...FOES_AT_THE_PIER, id: id(33), title: 'Otro lugar', placeId: id(21) },
      ),
    );
    const here = within(card('El puerto')).getAllByRole('button', {
      name: /^Preparar el encuentro/,
    });
    expect(here).toHaveLength(2);
    expect(within(card('La cripta')).queryByRole('button', { name: /^Preparar/ })).toBeNull();
  });

  test('is not offered on a scene the group is not in', async () => {
    const seated = await seat();
    await open(seated, {}, withEncounters(FOES_AT_THE_PIER), onThePierBoard());
    await cards();
    expect(screen.queryByRole('button', { name: /^Preparar el encuentro/ })).toBeNull();
  });

  test('is not offered while the place of the scene has no map to put them on', async () => {
    const seated = await seat();
    await seated.dossiers.save(
      seated.campaignId,
      withEncounters({ ...FOES_AT_THE_PIER, placeId: id(21) }),
      NO_DOSSIER_VERSION,
    );
    await seated.dossiers.setCurrentScene(seated.campaignId, SCENE_2);
    await open(seated, {}, null, onThePierBoard());
    await cards();
    expect(within(card('La cripta')).getByText('El grupo está aquí')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Preparar el encuentro/ })).toBeNull();
  });

  test('says to bring the group first when the table is on another board', async () => {
    const { board } = await openAtThePier(withEncounters(FOES_AT_THE_PIER), stubBoard());
    await act(async () => {
      fireEvent.click(prepareButton('Emboscada'));
    });
    expect(await screen.findByText(ENCOUNTER_NOT_HERE_MESSAGE)).toBeTruthy();
    expect(board.placeMany).not.toHaveBeenCalled();
  });

  test('keeps every button off while it works, and says what it is doing', async () => {
    const board = onThePierBoard();
    let release = () => {};
    board.viewAs.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () =>
            resolve({ ok: true, value: { version: 2, map: blankMap(10, 8), tokens: [] } });
        }),
    );
    await openAtThePier(withEncounters(FOES_AT_THE_PIER), board);
    await act(async () => {
      fireEvent.click(prepareButton('Emboscada'));
    });
    const working = document.getElementById(`play-encounter-${id(30)}`) as HTMLButtonElement;
    expect(working.textContent).toContain('Preparando…');
    expect(working.disabled).toBe(true);
    expect(
      (
        within(card('El puerto')).getByRole('button', {
          name: /^Llevar al grupo/,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await act(async () => release());
    await waitFor(() => expect(prepareButton('Emboscada').disabled).toBe(false));
  });

  test('says which creatures the bestiary lacks when it cannot be read', async () => {
    const seated = await seat();
    await seated.dossiers.save(
      seated.campaignId,
      withEncounters(FOES_AT_THE_PIER),
      NO_DOSSIER_VERSION,
    );
    await seated.dossiers.setCurrentScene(seated.campaignId, SCENE_1);
    const compendium = createFakeCompendium();
    await open(
      seated,
      { compendium: { ...compendium, monsters: async () => Promise.reject(new Error('down')) } },
      null,
      onThePierBoard(),
    );
    await cards();
    await within(card('El puerto')).findByRole('img');
    await act(async () => {
      fireEvent.click(prepareButton('Emboscada'));
    });
    expect(await screen.findByText('No están en el bestiario: 2 × goblin.')).toBeTruthy();
  });

  describe('with the AI as game master', () => {
    const dossier = () =>
      withEncounters(FOES_AT_THE_PIER, {
        ...FOES_AT_THE_PIER,
        id: id(34),
        title: 'Más',
        foeList: [{ monsterId: 'aboleth', count: 1 }],
      });

    async function bringTo(modeOf: 'ia' | 'copiloto' | 'humano', board: Stub = stubBoard()) {
      const seated = await seat();
      await seated.campaigns.setTableSettings(seated.campaignId, {
        ...DEFAULT_TABLE_SETTINGS,
        gmMode: modeOf,
      });
      await open(seated, {}, dossier(), board);
      await cards();
      await within(card('El puerto')).findByRole('img');
      await act(async () => {
        fireEvent.click(
          within(card('El puerto')).getByRole('button', { name: /^Llevar al grupo aquí/ }),
        );
      });
      await screen.findByText(/El grupo está aquí/);
      return board;
    }

    test('puts every encounter of a place on the board that was just made, once the group is there', async () => {
      const board = await bringTo('ia');
      expect(board.placeMany).toHaveBeenCalledTimes(1);
      expect(board.placeMany.mock.calls[0]?.[0].boardId).toBe(NEW_BOARD);
      expect(board.placeMany.mock.calls[0]?.[0].tokens).toHaveLength(3);
      expect(board.transfer.mock.invocationCallOrder[0]).toBeLessThan(
        board.placeMany.mock.invocationCallOrder[0] as number,
      );
      expect(
        screen.getByText(
          `${groupArrivedMessage(2)} Encuentro preparado: 2 × Goblin y 1 × Aboleth, ocultos.`,
        ),
      ).toBeTruthy();
    });

    test('leaves a board that was already there as it is', async () => {
      const board = stubBoard();
      board.goToMap.mockResolvedValueOnce({
        ok: true,
        value: { boardId: NEW_BOARD, created: false },
      });
      await bringTo('ia', board);
      expect(board.placeMany).not.toHaveBeenCalled();
    });

    test('does not guess the mode when the settings cannot be read', async () => {
      const board = stubBoard();
      const seated = await seat();
      await open(
        seated,
        {
          campaigns: {
            ...seated.campaigns,
            getSettings: async () => ({ ok: false, error: 'network' }),
          },
        },
        dossier(),
        board,
      );
      await cards();
      await within(card('El puerto')).findByRole('img');
      await act(async () => {
        fireEvent.click(
          within(card('El puerto')).getByRole('button', { name: /^Llevar al grupo aquí/ }),
        );
      });
      await screen.findByText(/El grupo está aquí/);
      expect(board.placeMany).not.toHaveBeenCalled();
    });

    test.each(['copiloto', 'humano'] as const)(
      'does nothing for a table in %s mode',
      async (mode) => {
        const board = await bringTo(mode);
        expect(board.placeMany).not.toHaveBeenCalled();
      },
    );
  });
});

describe('an improvised scene', () => {
  const open_ = () => {
    const summary = screen.getByText('Improvisar una escena');
    (summary.closest('details') as HTMLDetailsElement).open = true;
  };
  const nameField = () => screen.getByLabelText('Nombre de la escena') as HTMLInputElement;
  const mapField = () => screen.getByLabelText('Mapa') as HTMLSelectElement;
  const make = () => fireEvent.click(screen.getByRole('button', { name: 'Preparar escena' }));
  const improvised = () =>
    screen
      .getByRole('heading', { level: 2, name: 'Escenas improvisadas' })
      .closest('section') as HTMLElement;

  test('needs a name, and says so on the field, which the message describes', async () => {
    const seated = await seat();
    const board = await open(seated);
    await cards();
    open_();
    fireEvent.input(nameField(), { target: { value: '   ' } });
    make();
    const problem = await screen.findByText(IMPROVISED_NAME_MESSAGE);
    expect(nameField().getAttribute('aria-invalid')).toBe('true');
    expect(nameField().getAttribute('aria-describedby')).toContain(problem.id);
    expect(document.activeElement).toBe(nameField());
    expect(board.create).not.toHaveBeenCalled();
  });

  test('proposes the name the next scene would have, and warns that the players read it', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    open_();
    expect(nameField().value).toBe('Escena 5');
    expect(screen.getByText('Los jugadores verán este nombre.').id).toBe(
      nameField().getAttribute('aria-describedby'),
    );
  });

  test('offers a blank map and the maps of the library, a blank one first', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    open_();
    expect(Array.from(mapField().options).map((option) => option.textContent)).toStrictEqual([
      'Mapa básico en blanco',
      'Bosque',
      'Puerto viejo',
    ]);
    expect(mapField().value).toBe('basic');
  });

  test('becomes a board of the campaign with a blank map, and is listed apart from the scenes', async () => {
    const seated = await seat();
    const board = await open(seated);
    await cards();
    open_();
    fireEvent.input(nameField(), { target: { value: ' Batalla del puente ' } });
    make();
    expect(await screen.findByText(IMPROVISED_MADE_MESSAGE)).toBeTruthy();
    const listed = await within(improvised()).findByRole('heading', { name: 'Batalla del puente' });
    expect(listed).toBeTruthy();
    expect(board.create).toHaveBeenCalledWith({
      campaignId: seated.campaignId,
      mapId: expect.any(String),
      name: 'Batalla del puente',
    });
    expect(nameField().value).toBe('Escena 6');
    expect(screen.queryByText('Escena 4')).toBeNull();
    const { dossier } = await savedDossier(seated);
    expect(dossier?.scenes).toHaveLength(3);
    expect(dossier?.places).toHaveLength(2);
    const maps = await seated.maps.list();
    expect(maps.ok && maps.value.maps.some((map) => map.name === 'Batalla del puente')).toBe(true);
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(improvised()).getByRole('button', { name: /a Batalla del puente$/ }),
      ),
    );
  });

  test('may take a map of the library, whose picture it shows', async () => {
    const seated = await seat();
    const board = await open(seated);
    await cards();
    open_();
    fireEvent.input(nameField(), { target: { value: 'Emboscada' } });
    fireEvent.change(mapField(), { target: { value: MAP_B } });
    make();
    await within(improvised()).findByRole('heading', { name: 'Emboscada' });
    expect(board.create).toHaveBeenCalledWith({
      campaignId: seated.campaignId,
      mapId: MAP_B,
      name: 'Emboscada',
    });
    expect(
      await within(improvised()).findByRole('img', { name: 'Vista previa del mapa Bosque' }),
    ).toBeTruthy();
    const maps = await seated.maps.list();
    expect(maps.ok && maps.value.maps).toHaveLength(2);
  });

  test('lists only the boards no scene of the dossier takes the group to', async () => {
    const seated = await seat();
    const boards: BoardSummary[] = [
      {
        id: 'b1',
        name: 'Del puerto',
        version: 1,
        createdAt: '',
        sourceMapId: MAP_A,
        active: false,
      },
      { id: 'b2', name: 'Batalla', version: 1, createdAt: '', sourceMapId: MAP_B, active: true },
      { id: 'b3', name: 'A mano', version: 1, createdAt: '', sourceMapId: null, active: false },
    ];
    const stub = stubBoard(boards);
    await open(seated, { board: stub as never });
    await cards();
    const section = within(
      await screen
        .findByRole('heading', { name: 'Escenas improvisadas' })
        .then((h) => h.closest('section') as HTMLElement),
    );
    expect(section.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toStrictEqual([
      'Batalla',
      'A mano',
    ]);
    expect(section.getByText('La mesa juega aquí')).toBeTruthy();
    expect(screen.queryByText('Del puerto')).toBeNull();
  });

  test('has no section when every board is a scene of the dossier', async () => {
    const seated = await seat();
    const stub = stubBoard([
      {
        id: 'b1',
        name: 'Del puerto',
        version: 1,
        createdAt: '',
        sourceMapId: MAP_A,
        active: false,
      },
    ]);
    await open(seated, { board: stub as never });
    await cards();
    await waitFor(() => expect(stub.listBoards).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Escenas improvisadas' })).toBeNull();
  });

  test('has no section either when the boards cannot be listed', async () => {
    const seated = await seat();
    const stub = stubBoard();
    stub.listBoards.mockResolvedValue({ ok: false, error: 'network' } as never);
    await open(seated, { board: stub as never });
    await cards();
    await waitFor(() => expect(stub.listBoards).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Escenas improvisadas' })).toBeNull();
  });

  describe('taking the group to it', () => {
    const boards: BoardSummary[] = [
      { id: 'b2', name: 'Batalla', version: 1, createdAt: '', sourceMapId: MAP_B, active: false },
    ];
    const bringButton = () =>
      within(improvised()).getByRole('button', {
        name: /^Llevar al grupo aquí/,
      }) as HTMLButtonElement;

    test('activates its board, moves the party and says the group is in no scene of the dossier', async () => {
      const seated = await seat();
      await seated.dossiers.setCurrentScene(seated.campaignId, SCENE_1);
      const stub = stubBoard(boards);
      await open(seated, { board: stub as never });
      await cards();
      await screen.findByRole('heading', { name: 'Escenas improvisadas' });
      expect(screen.getByText('El grupo está aquí')).toBeTruthy();
      fireEvent.click(bringButton());
      expect(await screen.findByText(groupArrivedMessage(2))).toBeTruthy();
      expect(stub.activate).toHaveBeenCalledWith('b2');
      expect(stub.transfer).toHaveBeenCalledWith('b2', 2, undefined);
      expect(await seated.dossiers.currentScene(seated.campaignId)).toStrictEqual({
        ok: true,
        value: null,
      });
      await waitFor(() => expect(screen.queryByText('El grupo está aquí')).toBeNull());
      await waitFor(() => expect(document.activeElement).toBe(bringButton()));
    });

    test('says why when the board cannot be activated', async () => {
      const seated = await seat();
      const stub = stubBoard(boards);
      stub.activate.mockResolvedValue({ ok: false, error: 'board_not_found' } as never);
      await open(seated, { board: stub as never });
      await cards();
      await screen.findByRole('heading', { name: 'Escenas improvisadas' });
      fireEvent.click(bringButton());
      expect(await screen.findByText(/Este tablero se ha esfumado/)).toBeTruthy();
      expect(stub.transfer).not.toHaveBeenCalled();
    });

    test('waits for the answer, with every button off', async () => {
      const seated = await seat();
      const stub = stubBoard(boards);
      let release: () => void = () => {};
      stub.activate.mockImplementation(
        () =>
          new Promise((resolve) => {
            release = () => resolve({ ok: true, value: { boardId: 'b2' } } as never);
          }),
      );
      await open(seated, { board: stub as never });
      await cards();
      await screen.findByRole('heading', { name: 'Escenas improvisadas' });
      fireEvent.click(bringButton());
      await within(improvised()).findByRole('button', { name: /^Llevando…/ });
      expect(screen.getByRole('button', { name: 'Preparar escena' })).toHaveProperty(
        'disabled',
        true,
      );
      await act(async () => release());
      await waitFor(() => expect(bringButton().disabled).toBe(false));
      expect(stub.activate).toHaveBeenCalledTimes(1);
    });
  });

  test('keeps the name when its blank map cannot be kept, and says why', async () => {
    const seated = await seat();
    const failing: MapRepository = {
      ...seated.maps,
      create: async () => ({ ok: false, error: 'network' }),
    };
    const board = await open(seated, { maps: failing });
    await cards();
    open_();
    fireEvent.input(nameField(), { target: { value: 'Emboscada' } });
    make();
    expect(await screen.findByText(mapErrorMessage('network'))).toBeTruthy();
    expect(nameField().value).toBe('Emboscada');
    expect(board.create).not.toHaveBeenCalled();
  });

  test('leaves no blank map behind when its board cannot be made', async () => {
    const seated = await seat();
    const stub = stubBoard();
    stub.create.mockResolvedValue({ ok: false, error: 'too_many_boards' } as never);
    await open(seated, { board: stub as never });
    await cards();
    open_();
    fireEvent.input(nameField(), { target: { value: 'Emboscada' } });
    make();
    expect(await screen.findByText(boardErrorMessage('too_many_boards'))).toBeTruthy();
    expect(nameField().value).toBe('Emboscada');
    const maps = await seated.maps.list();
    expect(maps.ok && maps.value.maps.map((map) => map.name)).toStrictEqual([
      'Bosque',
      'Puerto viejo',
    ]);
    expect(screen.queryByRole('option', { name: 'Emboscada' })).toBeNull();
  });

  test('keeps a map of the library when its board cannot be made', async () => {
    const seated = await seat();
    const stub = stubBoard();
    stub.create.mockResolvedValue({ ok: false, error: 'too_many_boards' } as never);
    await open(seated, { board: stub as never });
    await cards();
    open_();
    fireEvent.input(nameField(), { target: { value: 'Emboscada' } });
    fireEvent.change(mapField(), { target: { value: MAP_B } });
    make();
    await screen.findByText(boardErrorMessage('too_many_boards'));
    const maps = await seated.maps.list();
    expect(maps.ok && maps.value.maps).toHaveLength(2);
  });

  test('does nothing while another thing is under way', async () => {
    const seated = await seat();
    const stub = stubBoard();
    stub.goToMap.mockImplementation(() => new Promise(() => {}));
    await open(seated, { board: stub as never });
    await cards();
    await within(card('El puerto')).findByRole('img');
    fireEvent.click(within(card('El puerto')).getByRole('button', { name: /^Llevar/ }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Preparar escena' })).toHaveProperty(
        'disabled',
        true,
      ),
    );
    open_();
    fireEvent.input(nameField(), { target: { value: 'Emboscada' } });
    fireEvent.submit(nameField().closest('form') as HTMLFormElement);
    await act(async () => {});
    expect(stub.create).not.toHaveBeenCalled();
  });
});

describe('a long summary', () => {
  const long = 'Una larga historia de gaviotas y de sal. '.repeat(6).trim();

  test('is cut to a few lines and can be read in full by keyboard or touch', async () => {
    const seated = await seat();
    await open(
      seated,
      {},
      makeDossier({
        scenes: [
          {
            id: SCENE_1,
            title: 'El puerto',
            summary: long,
            placeIds: [id(20)],
            npcIds: [],
            treasureIds: [],
          },
        ],
      }),
    );
    await cards();
    const summary = within(card('El puerto')).getByText(long);
    const more = within(card('El puerto')).getByRole('button', { name: 'Leer más' });
    expect(summary.hasAttribute('data-open')).toBe(false);
    expect(summary.hasAttribute('title')).toBe(false);
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(more.getAttribute('aria-controls')).toBe(summary.id);
    fireEvent.click(more);
    expect(summary.getAttribute('data-open')).toBe('true');
    expect(more.textContent).toBe('Leer menos');
    expect(more.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(more);
    expect(summary.hasAttribute('data-open')).toBe(false);
  });

  test('has no button to read more when it is short', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    expect(screen.queryByRole('button', { name: 'Leer más' })).toBeNull();
  });
});

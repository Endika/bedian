import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { MAP_LIMIT, type MapRepository } from '../../../src/application/board/MapRepository';
import { mapErrorMessage } from '../../../src/application/board/messages';
import type {
  CampaignWriter,
  GeneratedMap,
  MapDraftRequest,
  WriterResult,
} from '../../../src/application/campaign/dossier/CampaignWriter';
import {
  type DossierRepository,
  NO_DOSSIER_VERSION,
} from '../../../src/application/campaign/dossier/DossierRepository';
import { dossierErrorMessage } from '../../../src/application/campaign/dossier/dossierMessages';
import {
  MISSING_MAP_MESSAGE,
  RETRY_SAVE_LABEL,
} from '../../../src/application/campaign/dossier/placeMapMessages';
import {
  IMPROVISED_NAME_MESSAGE,
  NO_DOSSIER_MESSAGE,
  NO_SCENES_MESSAGE,
  SCENE_ADDED_MESSAGE,
  UNREADABLE_DOSSIER_MESSAGE,
} from '../../../src/application/campaign/play/playMessages';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import { mapOf } from '../../application/board/generated/generatedMapFixtures';
import { openMap } from '../../domain/board/moveFixtures';
import { makeDossier as fixture, id } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { boardToken } from '../../server/board/boardFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';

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
      { id: SCENE_1, title: 'El puerto', summary: 'Gaviotas y sal.', placeIds: [id(20)] },
      { id: SCENE_2, title: 'La cripta', summary: 'Huele a humedad.', placeIds: [id(21)] },
      { id: SCENE_3, title: 'El puente', summary: '', placeIds: [] },
    ],
    places: [place(20, 'Muelle', MAP_A), place(21, 'Cripta', null)],
    encounters: [{ ...fixture().encounters[0]!, where: 'Al fondo' }],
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

/** A table that was on another board with two of the party on it, and a map that has no board yet. */
function stubBoard() {
  const party = [boardToken({ id: 'p1', x: 1, y: 1 }), boardToken({ id: 'p2', x: 2, y: 1 })];
  const view = (tokens: ReturnType<typeof boardToken>[]) => ({
    ok: true as const,
    value: {
      version: 2,
      viewer: 'gm',
      map: { ...openMap(10, 8), fog: false },
      fog: {} as never,
      tokens,
      viewers: [],
    },
  });
  const board = {
    listBoards: vi.fn(async () => ({
      ok: true as const,
      value: [{ id: OLD_BOARD, name: 'Viejo', version: 1, createdAt: '', active: true }],
    })),
    goToMap: vi.fn(async () => ({
      ok: true as const,
      value: { boardId: NEW_BOARD, created: true },
    })),
    viewAs: vi.fn(async ({ boardId }: { boardId: string }) =>
      view(boardId === OLD_BOARD ? party : []),
    ),
    placeMany: vi.fn(async () => ({
      ok: true as const,
      value: { version: 3, tokenIds: [], tokens: [] },
    })),
    remove: vi.fn(async () => ({ ok: true as const, value: { version: 4, tokens: [] } })),
  };
  return board;
}

type Stub = ReturnType<typeof stubBoard>;

const pathOf = (campaignId: string) => `/bedian/campanas/${campaignId}/jugar`;

async function open(
  seated: Seat,
  more: Parameters<typeof renderApp>[1] = {},
  dossier: Dossier | null = makeDossier(),
) {
  if (dossier) await seated.dossiers.save(seated.campaignId, dossier, NO_DOSSIER_VERSION);
  const board = stubBoard();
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

const card = (title: string) =>
  screen.getByRole('heading', { level: 2, name: new RegExp(title) }).closest('li') as HTMLElement;
const cards = async () => {
  await waitFor(() => expect(document.querySelector('.play-cards')).not.toBeNull());
  return Array.from(document.querySelectorAll('.play-cards > li')) as HTMLElement[];
};
const savedDossier = async (seated: Seat) => {
  const result = await seated.dossiers.load(seated.campaignId);
  if (!result.ok || !result.value?.dossier) throw new Error('no dossier');
  return result.value;
};

describe('access', () => {
  test('without accounts only the closed tavern message shows', async () => {
    renderApp(pathOf('x'), { features: { accounts: false } });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Jugar');
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
  });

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

  test('a player is told it is for the game master', async () => {
    const seated = await seat();
    seated.store.addPlayer(seated.campaignId, 'user-ben@example.com');
    renderApp(pathOf(seated.campaignId), {
      auth: seated.auth,
      campaigns: seated.store.as('user-ben@example.com'),
      dossiers: seated.dossierStore.as('user-ben@example.com'),
    });
    expect((await screen.findByRole('alert')).textContent).toContain(
      dossierErrorMessage('forbidden'),
    );
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Volver a la campaña' }).getAttribute('href')).toBe(
      `/bedian/campanas/${seated.campaignId}`,
    );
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
    expect((await screen.findByRole('alert')).textContent).toContain(
      dossierErrorMessage('network'),
    );
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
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

  test('a campaign with no dossier sends the person to write one', async () => {
    const seated = await seat();
    await open(seated, {}, null);
    expect((await screen.findByRole('alert')).textContent).toContain(NO_DOSSIER_MESSAGE);
  });

  test('a dossier that cannot be read is told so', async () => {
    const seated = await seat();
    await seated.dossiers.save(seated.campaignId, makeDossier(), NO_DOSSIER_VERSION);
    seated.dossierStore.corrupt(seated.campaignId, { junk: 1 });
    await open(seated, {}, null);
    expect((await screen.findByRole('alert')).textContent).toContain(UNREADABLE_DOSSIER_MESSAGE);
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

  test('link to the table and back to the campaign', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    expect(screen.getByRole('link', { name: 'Ir a la mesa' }).getAttribute('href')).toBe(
      `/bedian/campanas/${seated.campaignId}/mesa`,
    );
    expect(screen.getByRole('link', { name: 'Volver a la campaña' }).getAttribute('href')).toBe(
      `/bedian/campanas/${seated.campaignId}`,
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
    expect(board.placeMany).toHaveBeenCalledTimes(1);
    expect(board.remove).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/La mesa está en la escena\. Pegadas 2 fichas\./)).toBeTruthy();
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
    await waitFor(() => expect(bringButton('El puerto').textContent).toBe('Llevando…'));
    const buttons = [
      ...document.querySelectorAll<HTMLButtonElement>('.play-cards button'),
      screen.getByRole('button', { name: 'Crear escena' }) as HTMLButtonElement,
    ];
    expect(buttons.length).toBeGreaterThan(3);
    expect(buttons.every((button) => button.disabled)).toBe(true);
    fireEvent.click(bringButton('El puerto'));
    await act(async () => release());
    await waitFor(() => expect(bringButton('El puerto').textContent).toBe('Llevar al grupo aquí'));
    expect(board.goToMap).toHaveBeenCalledTimes(1);
    expect(bringButton('El puerto').disabled).toBe(false);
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

  test('a basic map for a scene with no place makes the place, named after the scene', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    fireEvent.click(within(card('El puente')).getByRole('button', { name: /^Mapa básico/ }));
    await within(card('El puente')).findByRole('button', { name: /^Llevar al grupo aquí/ });
    const { dossier } = await savedDossier(seated);
    const scene = dossier?.scenes[2];
    const made = dossier?.places.find((candidate) => candidate.id === scene?.placeIds[0]);
    expect(made?.name).toBe('El puente');
    expect(made?.mapId).not.toBeNull();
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
  });

  test('the AI draws the map of the place from its name and the summary of the scene, and it is linked', async () => {
    const seated = await seat();
    const { writer, pending } = mapWriter();
    await open(seated, { writer });
    await cards();
    const button = () =>
      within(card('La cripta')).getByRole('button', { name: /^Generar mapa/ }) as HTMLButtonElement;
    fireEvent.click(button());
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(pending[0]?.request.request).toBe('Cripta: Huele a humedad.');
    expect(button().textContent).toBe('Dibujando…');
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
  });

  test('asks for the title of a scene with no place', async () => {
    const seated = await seat();
    const { writer, pending } = mapWriter();
    await open(seated, { writer });
    await cards();
    fireEvent.click(within(card('El puente')).getByRole('button', { name: /^Generar mapa/ }));
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(pending[0]?.request.request).toBe('El puente');
    await answer(pending[0] as Pending, { ok: true, value: mapOf() });
    await within(card('El puente')).findByRole('button', { name: /^Llevar al grupo aquí/ });
    expect((await savedDossier(seated)).dossier?.places).toHaveLength(3);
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
    fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Generar mapa/ }));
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
    fireEvent.click(within(card('La cripta')).getByRole('button', { name: /^Generar mapa/ }));
    await waitFor(() => expect(pending).toHaveLength(1));
    await answer(pending[0] as Pending, { ok: false, error: 'unavailable' } as never);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(
      (
        within(card('La cripta')).getByRole('button', {
          name: /^Generar mapa/,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });
});

describe('an improvised scene', () => {
  const open_ = () => {
    const summary = screen.getByText('Escena improvisada');
    (summary.closest('details') as HTMLDetailsElement).open = true;
  };
  const nameField = () => screen.getByLabelText('Nombre de la escena') as HTMLInputElement;
  const mapField = () => screen.getByLabelText('Mapa') as HTMLSelectElement;
  const create = () => fireEvent.click(screen.getByRole('button', { name: 'Crear escena' }));

  test('needs a name, and says so on the field', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    open_();
    fireEvent.input(nameField(), { target: { value: '   ' } });
    create();
    expect((await screen.findByText(IMPROVISED_NAME_MESSAGE)).textContent).toBe(
      IMPROVISED_NAME_MESSAGE,
    );
    expect(nameField().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(nameField());
    expect((await savedDossier(seated)).dossier?.scenes).toHaveLength(3);
  });

  test('offers a blank map, none and the maps of the library, a blank one first', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    open_();
    expect(Array.from(mapField().options).map((option) => option.textContent)).toStrictEqual([
      'Mapa básico en blanco',
      'Sin mapa todavía',
      'Bosque',
      'Puerto viejo',
    ]);
    expect(mapField().value).toBe('basic');
  });

  test('is added to the dossier with a blank map of its own and shows as a card', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    open_();
    fireEvent.input(nameField(), { target: { value: ' Batalla del puente ' } });
    create();
    expect(await screen.findByText(SCENE_ADDED_MESSAGE)).toBeTruthy();
    expect(
      await within(card('Batalla del puente')).findByRole('button', {
        name: /^Llevar al grupo aquí/,
      }),
    ).toBeTruthy();
    expect(screen.getByText('Escena 4')).toBeTruthy();
    expect(nameField().value).toBe('');
    const { dossier } = await savedDossier(seated);
    expect(dossier?.scenes[3]?.title).toBe('Batalla del puente');
    expect(dossier?.places[2]?.name).toBe('Batalla del puente');
    expect(dossier?.places[2]?.mapId).not.toBeNull();
    expect(dossier?.scenes[3]?.placeIds).toStrictEqual([dossier?.places[2]?.id]);
  });

  test('may take a map of the library, or none yet', async () => {
    const seated = await seat();
    await open(seated);
    await cards();
    open_();
    fireEvent.input(nameField(), { target: { value: 'Emboscada' } });
    fireEvent.change(mapField(), { target: { value: MAP_B } });
    create();
    await screen.findByText(SCENE_ADDED_MESSAGE);
    fireEvent.input(nameField(), { target: { value: 'Persecución' } });
    fireEvent.change(mapField(), { target: { value: 'none' } });
    create();
    await waitFor(() => expect(screen.getAllByText('Escena 5')).toHaveLength(1));
    const { dossier } = await savedDossier(seated);
    expect([dossier?.places[2]?.mapId, dossier?.places[3]?.mapId]).toStrictEqual([MAP_B, null]);
    expect(within(card('Persecución')).getByRole('button', { name: /^Generar mapa/ })).toBeTruthy();
  });

  test('keeps the name when it cannot be saved, and says why', async () => {
    const seated = await seat();
    const refusing: DossierRepository = {
      ...seated.dossiers,
      save: async () => ({ ok: false, error: 'invalid' }),
    };
    await open(seated, { dossiers: refusing });
    await cards();
    open_();
    fireEvent.input(nameField(), { target: { value: 'Emboscada' } });
    fireEvent.change(mapField(), { target: { value: 'none' } });
    create();
    expect(await screen.findByText(dossierErrorMessage('invalid'))).toBeTruthy();
    expect(nameField().value).toBe('Emboscada');
    expect(screen.queryByText('Escena 4')).toBeNull();
  });

  test('is not made when its blank map cannot be kept', async () => {
    const seated = await seat();
    const failing: MapRepository = {
      ...seated.maps,
      create: async () => ({ ok: false, error: 'network' }),
    };
    await open(seated, { maps: failing });
    await cards();
    open_();
    fireEvent.input(nameField(), { target: { value: 'Emboscada' } });
    create();
    expect(await screen.findByText(mapErrorMessage('network'))).toBeTruthy();
    expect((await savedDossier(seated)).dossier?.scenes).toHaveLength(3);
  });

  test('does nothing while another thing is under way', async () => {
    const seated = await seat();
    const board = stubBoard();
    board.goToMap.mockImplementation(() => new Promise(() => {}));
    await open(seated, { board: board as never });
    await cards();
    await within(card('El puerto')).findByRole('img');
    fireEvent.click(within(card('El puerto')).getByRole('button', { name: /^Llevar/ }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Crear escena' })).toHaveProperty('disabled', true),
    );
    open_();
    fireEvent.input(nameField(), { target: { value: 'Emboscada' } });
    fireEvent.submit(nameField().closest('form') as HTMLFormElement);
    await act(async () => {});
    expect((await savedDossier(seated)).dossier?.scenes).toHaveLength(3);
  });
});

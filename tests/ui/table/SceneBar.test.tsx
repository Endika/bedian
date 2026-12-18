import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { NO_DOSSIER_VERSION } from '../../../src/application/campaign/dossier/DossierRepository';
import { SCENE_NOT_NOTED_MESSAGE } from '../../../src/application/campaign/play/playMessages';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import { NO_PLACES_MESSAGE } from '../../../src/ui/table/SceneBar';
import { makeDossier as fixture, id } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeCompendium } from '../../fakes/fakeCompendium';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { type TableWorld, tableWorld, USER } from '../board/tableWorld';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';

const A = 'b0000000-0000-4000-8000-00000000000a';
const B = 'b0000000-0000-4000-8000-00000000000b';
const MAP_A = id(90);
const MAP_B = id(91);
const SCENE_1 = id(10);
const SCENE_2 = id(11);
const SCENE_3 = id(12);

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recordingContext() as never);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const place = (n: number, name: string, mapId: string | null) => ({
  id: id(n),
  name,
  description: '',
  secret: '',
  mapId,
});

const FOES = {
  ...fixture().encounters[0]!,
  id: id(30),
  title: 'Emboscada',
  placeId: id(20),
  foeList: [{ monsterId: 'goblin', count: 2 }],
};

/** Three scenes: the first at a place on board A, the second at one on board B, the third at none. */
const dossier = (overrides: Partial<Dossier> = {}): Dossier =>
  fixture({
    scenes: [
      { id: SCENE_1, title: 'La cripta', summary: '', placeIds: [id(20)] },
      { id: SCENE_2, title: 'El bosque', summary: '', placeIds: [id(21)] },
      { id: SCENE_3, title: 'El puente', summary: '', placeIds: [] },
    ],
    places: [place(20, 'Cripta', MAP_A), place(21, 'Claro', MAP_B)],
    encounters: [FOES],
    ...overrides,
  });

async function table(
  role: 'gm' | 'player',
  stored: Dossier | null = dossier(),
  current: string | null = SCENE_1,
) {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', sourceMapId: MAP_A },
    { id: B, name: 'El bosque', sourceMapId: MAP_B },
  ]);
  const dossierStore = createFakeDossierStore({ campaigns: world.campaignStore });
  const dossiers = dossierStore.as(USER);
  if (stored) await dossiers.save(world.campaignId, stored, NO_DOSSIER_VERSION);
  if (current) await dossiers.setCurrentScene(world.campaignId, current);
  const maps = createFakeMapStore().as(USER);
  await maps.create({ id: MAP_A, name: 'Cripta', map: blankMap(8, 8) });
  await maps.create({ id: MAP_B, name: 'Claro', map: blankMap(8, 8) });
  const trips: string[] = [];
  const gateway: TableWorld['gateway'] = {
    ...world.gateway,
    goToMap: async (_campaignId, mapId) => {
      trips.push(mapId);
      const boardId = mapId === MAP_B ? B : A;
      await world.gateway.activate(boardId);
      return { ok: true, value: { boardId, created: false } };
    },
    transfer: async () => ({
      ok: true,
      value: { fromBoardId: A, moved: 1, elsewhere: 0, version: 3 },
    }),
  };
  return { world, gateway, dossiers, maps, trips, dossierStore };
}

const open = (t: Awaited<ReturnType<typeof table>>, extra: Parameters<typeof renderApp>[1] = {}) =>
  renderApp(`/bedian/campanas/${t.world.campaignId}/mesa`, {
    auth: t.world.auth,
    campaigns: t.world.campaignStore.as(USER),
    seats: t.world.seats,
    board: t.gateway,
    dossiers: t.dossiers,
    maps: t.maps,
    ...extra,
  });

const bar = async () => within(await screen.findByRole('region', { name: 'Escena de la partida' }));

describe('who has the bar', () => {
  test('the game master has it, with the scene the group is in', async () => {
    open(await table('gm'));
    const scene = await bar();
    expect(scene.getByText('Escena 1 de 3')).toBeTruthy();
    expect(scene.getByText('La cripta')).toBeTruthy();
    expect(scene.getByText('El grupo está aquí')).toBeTruthy();
  });

  test('a player never has it, nor is the dossier read for them', async () => {
    const t = await table('player');
    open(t);
    await screen.findByRole('application');
    expect(screen.queryByRole('region', { name: 'Escena de la partida' })).toBeNull();
    expect(screen.queryByText('Escena 1 de 3')).toBeNull();
  });

  test('a campaign with no dossier has none', async () => {
    open(await table('gm', null, null));
    await screen.findByRole('application');
    expect(screen.queryByRole('region', { name: 'Escena de la partida' })).toBeNull();
  });

  test('a dossier that throws when read has none', async () => {
    const t = await table('gm');
    open(t, {
      dossiers: {
        ...t.dossiers,
        load: () => Promise.reject(new Error('boom')),
      },
    });
    await screen.findByRole('application');
    expect(screen.queryByRole('region', { name: 'Escena de la partida' })).toBeNull();
  });

  test('a map library that fails has none', async () => {
    const t = await table('gm');
    open(t, {
      maps: { ...t.maps, outline: async () => ({ ok: false as const, error: 'network' as const }) },
    });
    await screen.findByRole('application');
    expect(screen.queryByRole('region', { name: 'Escena de la partida' })).toBeNull();
  });

  test('a map library still loading has none', async () => {
    const t = await table('gm');
    open(t, { maps: { ...t.maps, outline: () => new Promise(() => {}) } });
    await screen.findByRole('application');
    expect(screen.queryByRole('region', { name: 'Escena de la partida' })).toBeNull();
  });

  test('a dossier without scenes has none', async () => {
    open(await table('gm', dossier({ scenes: [] })));
    await screen.findByRole('application');
    expect(screen.queryByRole('region', { name: 'Escena de la partida' })).toBeNull();
  });

  test('a dossier that cannot be read has none', async () => {
    const t = await table('gm');
    open(t, {
      dossiers: {
        ...t.dossiers,
        load: async () => ({ ok: false as const, error: 'network' as const }),
      },
    });
    await screen.findByRole('application');
    expect(screen.queryByRole('region', { name: 'Escena de la partida' })).toBeNull();
  });

  test('the quick game has none', async () => {
    const t = await table('gm');
    renderApp('/bedian/mesa', { auth: t.world.auth, board: t.gateway, dossiers: t.dossiers });
    await screen.findByRole('heading', { level: 1, name: 'Partida rápida' });
    await act(async () => {});
    expect(screen.queryByRole('region', { name: 'Escena de la partida' })).toBeNull();
  });

  test('opens on the first scene when the scene the group is in cannot be told', async () => {
    const t = await table('gm');
    open(t, {
      dossiers: {
        ...t.dossiers,
        currentScene: async () => ({ ok: false as const, error: 'network' as const }),
      },
    });
    expect((await bar()).getByText('Escena 1 de 3')).toBeTruthy();
  });

  test('does not tell where the table is when no board comes from a library map', async () => {
    const t = await table('gm');
    open(t, {
      board: {
        ...t.gateway,
        listBoards: async (campaignId) => {
          const listed = await t.gateway.listBoards(campaignId);
          return listed.ok
            ? {
                ok: true,
                value: listed.value.map((summary) => ({ ...summary, sourceMapId: null })),
              }
            : listed;
        },
      },
    });
    const scene = await bar();
    expect(scene.getByText('Escena 1 de 3')).toBeTruthy();
  });

  test('with no board active it tells no group and opens on the first scene', async () => {
    const t = await table('gm', dossier(), SCENE_2);
    open(t, {
      board: {
        ...t.gateway,
        listBoards: async (campaignId) => {
          const listed = await t.gateway.listBoards(campaignId);
          return listed.ok
            ? { ok: true, value: listed.value.map((summary) => ({ ...summary, active: false })) }
            : listed;
        },
      },
    });
    const scene = await bar();
    expect(scene.getByText('Escena 1 de 3')).toBeTruthy();
    expect(scene.queryByText('El grupo está aquí')).toBeNull();
    expect(scene.queryByText(/^El grupo está en:/)).toBeNull();
  });

  test('tells where the group is by its board even when no scene was noted', async () => {
    open(await table('gm', dossier(), null));
    const scene = await bar();
    expect(scene.getByText('Escena 1 de 3')).toBeTruthy();
    expect(scene.getByText('El grupo está aquí')).toBeTruthy();
    expect(scene.queryByText(/^Estás viendo/)).toBeNull();
    expect(scene.queryByText(/^El grupo está en:/)).toBeNull();
  });

  test('puts the group where its board is, not in the scene last noted', async () => {
    open(await table('gm', dossier(), SCENE_2));
    const scene = await bar();
    expect(scene.getByText('La cripta')).toBeTruthy();
    expect(scene.getByText('El grupo está aquí')).toBeTruthy();
  });
});

describe('moving between scenes', () => {
  test('Siguiente and Anterior go through the dossier in order and stop at its ends', async () => {
    open(await table('gm'));
    const scene = await bar();
    const previous = scene.getByRole('button', { name: 'Anterior' }) as HTMLButtonElement;
    const next = scene.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement;
    expect(previous.disabled).toBe(true);
    fireEvent.click(next);
    expect(scene.getByText('Escena 2 de 3')).toBeTruthy();
    expect(scene.getByText('El bosque')).toBeTruthy();
    expect(scene.queryByText('El grupo está aquí')).toBeNull();
    expect(scene.getByText('El grupo está en: La cripta')).toBeTruthy();
    expect(scene.getByText('Estás viendo:')).toBeTruthy();
    fireEvent.click(next);
    expect(scene.getByText('El puente')).toBeTruthy();
    expect(next.disabled).toBe(true);
    fireEvent.click(previous);
    expect(scene.getByText('El bosque')).toBeTruthy();
  });

  test('the keyboard goes to the other button when the one pressed has nowhere to go', async () => {
    open(await table('gm', dossier(), SCENE_2));
    const scene = await bar();
    fireEvent.click(scene.getByRole('button', { name: 'Anterior' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(scene.getByRole('button', { name: 'Siguiente' })),
    );
  });

  test('only opens a scene: the group stays where it was', async () => {
    const t = await table('gm');
    open(t);
    const scene = await bar();
    fireEvent.click(scene.getByRole('button', { name: 'Siguiente' }));
    await act(async () => {});
    expect(t.trips).toStrictEqual([]);
  });
});

describe('going to a place', () => {
  test('lists the places of the scene with a map', async () => {
    open(await table('gm', dossier(), SCENE_1));
    const scene = await bar();
    expect(scene.getByRole('button', { name: 'Cripta' })).toBeTruthy();
    expect(scene.queryByRole('button', { name: 'Claro' })).toBeNull();
  });

  test('says where to draw a map when the scene has no place with one', async () => {
    open(await table('gm'));
    const scene = await bar();
    fireEvent.click(scene.getByRole('button', { name: 'Siguiente' }));
    fireEvent.click(scene.getByRole('button', { name: 'Siguiente' }));
    expect(scene.getByText(NO_PLACES_MESSAGE)).toBeTruthy();
  });

  test('takes the table and the group there, notes the scene and shows the board', async () => {
    const t = await table('gm');
    open(t);
    const scene = await bar();
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    fireEvent.click(scene.getByRole('button', { name: 'Siguiente' }));
    fireEvent.click(scene.getByRole('button', { name: 'Claro' }));
    expect(await scene.findByText(/el grupo ha llegado con ella \(1 ficha\)/)).toBeTruthy();
    expect(t.trips).toStrictEqual([MAP_B]);
    expect(await scene.findByText('El grupo está aquí')).toBeTruthy();
    expect(scene.queryByText(/^El grupo está en:/)).toBeNull();
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
    const current = await t.dossiers.currentScene(t.world.campaignId);
    expect(current.ok && current.value).toBe(SCENE_2);
  });

  test('says so when the scene could not be noted, and still goes', async () => {
    const t = await table('gm');
    open(t, {
      dossiers: {
        ...t.dossiers,
        setCurrentScene: async () => ({ ok: false as const, error: 'network' as const }),
      },
    });
    const scene = await bar();
    fireEvent.click(scene.getByRole('button', { name: 'Siguiente' }));
    fireEvent.click(scene.getByRole('button', { name: 'Claro' }));
    expect(await scene.findByText(new RegExp(SCENE_NOT_NOTED_MESSAGE))).toBeTruthy();
    expect(scene.queryByText('El grupo está aquí')).toBeNull();
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
  });

  test('says why when the table cannot go, and stays', async () => {
    const t = await table('gm');
    open(t, {
      board: {
        ...t.gateway,
        goToMap: async () => ({ ok: false as const, error: 'forbidden' as const }),
      },
    });
    const scene = await bar();
    fireEvent.click(scene.getByRole('button', { name: 'Cripta' }));
    await waitFor(() => expect(scene.getByRole('status').textContent).not.toBe(''));
    expect(screen.getByRole('application', { name: /^Tablero La cripta/ })).toBeTruthy();
  });

  test('closes the menu once a place is chosen, and a second press while going does nothing', async () => {
    const t = await table('gm');
    open(t);
    const scene = await bar();
    const menu = document.querySelector('.scene-bar-menu') as HTMLDetailsElement;
    menu.open = true;
    const here = scene.getByRole('button', { name: 'Cripta' });
    fireEvent.click(here);
    fireEvent.click(here);
    await scene.findByText(/el grupo ha llegado/);
    expect(menu.open).toBe(false);
    expect(t.trips).toStrictEqual([MAP_A]);
  });

  test('with the AI as game master the foes of the place go on its board as the group arrives', async () => {
    const t = await table('gm');
    const campaigns = t.world.campaignStore.as(USER);
    open(t, {
      campaigns: {
        ...campaigns,
        getSettings: async (campaignId) => {
          const settings = await campaigns.getSettings(campaignId);
          return settings.ok ? { ok: true, value: { ...settings.value, gmMode: 'ia' } } : settings;
        },
      },
      board: {
        ...t.gateway,
        goToMap: async (campaignId, mapId) => {
          const went = await t.gateway.goToMap(campaignId, mapId);
          return went.ok ? { ok: true, value: { ...went.value, created: true } } : went;
        },
      },
    });
    const scene = await bar();
    fireEvent.click(scene.getByRole('button', { name: 'Cripta' }));
    expect(await scene.findByText(/Encuentro preparado: 2 × Goblin, ocultos\./)).toBeTruthy();
  });
});

describe('going to a place with a human game master', () => {
  test('places no foes, even where the dossier has them', async () => {
    const t = await table('gm');
    const campaigns = t.world.campaignStore.as(USER);
    open(t, {
      campaigns: {
        ...campaigns,
        getSettings: async (campaignId) => {
          const settings = await campaigns.getSettings(campaignId);
          return settings.ok
            ? { ok: true, value: { ...settings.value, gmMode: 'humano' } }
            : settings;
        },
      },
    });
    const scene = await bar();
    fireEvent.click(scene.getByRole('button', { name: 'Cripta' }));
    await scene.findByText(/el grupo ha llegado/);
    expect(
      t.world.fakes
        .get(A)
        ?.store.board.tokens.filter((token) => token.side === 'foe' && token.hidden),
    ).toHaveLength(0);
  });
});

describe('preparing the encounter', () => {
  test('offers it for the place the table is on, once the group is in the scene', async () => {
    open(await table('gm'));
    const scene = await bar();
    expect(
      await scene.findByRole('button', { name: /^Preparar el encuentro: Emboscada/ }),
    ).toBeTruthy();
  });

  test('puts the foes on the board, hidden, and says so', async () => {
    const t = await table('gm');
    open(t);
    const scene = await bar();
    fireEvent.click(await scene.findByRole('button', { name: /^Preparar el encuentro/ }));
    expect(await scene.findByText('Encuentro preparado: 2 × Goblin, ocultos.')).toBeTruthy();
    const foes = t.world.fakes
      .get(A)
      ?.store.board.tokens.filter((token) => token.side === 'foe' && token.hidden);
    expect(foes).toHaveLength(2);
  });

  test('says which foes it could not place when the bestiary cannot be had', async () => {
    const t = await table('gm');
    open(t, {
      compendium: {
        ...createFakeCompendium(),
        monsters: async () => {
          throw new Error('offline');
        },
      },
    });
    const scene = await bar();
    fireEvent.click(await scene.findByRole('button', { name: /^Preparar el encuentro/ }));
    expect(await scene.findByText('No están en el bestiario: 2 × goblin.')).toBeTruthy();
  });

  test('is not offered while the scene seen is not the one the group is in', async () => {
    open(await table('gm'));
    const scene = await bar();
    await scene.findByRole('button', { name: /^Preparar el encuentro/ });
    fireEvent.click(scene.getByRole('button', { name: 'Siguiente' }));
    expect(scene.queryByRole('button', { name: /^Preparar el encuentro/ })).toBeNull();
  });

  test('shows the title of each only when the place has several', async () => {
    const hidden = (button: HTMLElement) => button.querySelector('span')?.className;
    open(await table('gm'));
    const alone = await bar();
    expect(hidden(await alone.findByRole('button', { name: /^Preparar el encuentro/ }))).toBe(
      'visually-hidden',
    );
    cleanup();
    const second = { ...FOES, id: id(31), title: 'Refuerzos' };
    open(await table('gm', dossier({ encounters: [FOES, second] })));
    const scene = await bar();
    await scene.findByRole('button', { name: /^Preparar el encuentro: Emboscada/ });
    expect(
      scene
        .getAllByRole('button', { name: /^Preparar el encuentro/ })
        .map((button) => hidden(button)),
    ).toStrictEqual(['', '']);
  });
});

describe('the list of scenes', () => {
  const openList = async (
    t: Awaited<ReturnType<typeof table>>,
    extra: Parameters<typeof renderApp>[1] = {},
  ) => {
    open(t, extra);
    const scene = await bar();
    fireEvent.click(scene.getByRole('button', { name: 'Escenas' }));
    return within(await screen.findByRole('dialog', { name: 'Escenas de la campaña' }));
  };

  test('shows every scene in order with its summary, its places and the mark of the current one', async () => {
    const withSummary = dossier({
      scenes: [
        { id: SCENE_1, title: 'La cripta', summary: 'Huele a humedad.', placeIds: [id(20)] },
        { id: SCENE_2, title: 'El bosque', summary: '', placeIds: [id(21), id(22)] },
        { id: SCENE_3, title: 'El puente', summary: '', placeIds: [] },
      ],
      places: [place(20, 'Cripta', MAP_A), place(21, 'Claro', MAP_B), place(22, 'Cueva', null)],
    });
    const list = await openList(await table('gm', withSummary));
    const cards = list
      .getAllByRole('listitem')
      .filter((item) => item.classList.contains('scene-picker-card'));
    expect(cards.map((card) => card.querySelector('h3')?.textContent)).toStrictEqual([
      'Escena 1 La cripta',
      'Escena 2 El bosque',
      'Escena 3 El puente',
    ]);
    expect(list.getByText('Huele a humedad.')).toBeTruthy();
    expect(list.getAllByText('El grupo está aquí')).toHaveLength(1);
    expect(cards[0]?.getAttribute('data-current')).toBe('true');
    expect(within(cards[1] as HTMLElement).getByText('Cueva')).toBeTruthy();
  });

  test('a place without a map says so and leads to the dossier; so does a scene with no place', async () => {
    const list = await openList(await table('gm'));
    const links = list.getAllByRole('link', { name: /dossier|dosier/i });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]?.getAttribute('href')).toMatch(/^\/bedian\/campanas\/[0-9a-f-]+\/dosier$/);
    expect(list.getAllByText(/Sin mapa/).length).toBeGreaterThan(0);
  });

  test('a place the dossier names with no map in the library says so too', async () => {
    const list = await openList(
      await table(
        'gm',
        dossier({ places: [place(20, 'Cripta', null), place(21, 'Claro', MAP_B)] }),
      ),
    );
    expect(list.getByText('Cripta')).toBeTruthy();
    expect(list.getAllByText(/Sin mapa/).length).toBeGreaterThan(0);
  });

  test('takes the group to the place chosen, makes that scene the current one and closes', async () => {
    const t = await table('gm');
    open(t);
    const scene = await bar();
    fireEvent.click(scene.getByRole('button', { name: 'Escenas' }));
    const list = within(await screen.findByRole('dialog', { name: 'Escenas de la campaña' }));
    fireEvent.click(
      list.getByRole('button', { name: /^Llevar al grupo aquí\s+a Claro, escena 2/ }),
    );
    expect(await scene.findByText(/el grupo ha llegado con ella/)).toBeTruthy();
    expect(t.trips).toStrictEqual([MAP_B]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(scene.getByText('Escena 2 de 3')).toBeTruthy();
    const current = await t.dossiers.currentScene(t.world.campaignId);
    expect(current.ok && current.value).toBe(SCENE_2);
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
  });

  test('closes with its button or Escape, and the keyboard goes back to the button that opened it', async () => {
    const list = await openList(await table('gm'));
    const opener = screen.getByRole('button', { name: 'Escenas' });
    fireEvent.click(list.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
    fireEvent.click(opener);
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(opener);
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'a' });
    expect(screen.queryByRole('dialog')).not.toBeNull();
  });

  test('moves the focus into the panel when it opens', async () => {
    const list = await openList(await table('gm'));
    expect(document.activeElement).toBe(list.getByRole('heading', { level: 2 }));
  });

  test('the pictures wait until they are on screen when the browser can tell', async () => {
    const watched: Element[] = [];
    const callbacks: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
    const seeIt = (entries: { isIntersecting: boolean }[]) => {
      for (const callback of callbacks) callback(entries);
    };
    let disconnected = 0;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof seeIt) {
          callbacks.push(callback);
        }
        observe(element: Element) {
          watched.push(element);
        }
        disconnect() {
          disconnected += 1;
        }
      },
    );
    const list = await openList(await table('gm'));
    expect(watched.length).toBe(2);
    expect(list.queryByRole('img')).toBeNull();
    act(() => seeIt([{ isIntersecting: false }]));
    expect(list.queryByRole('img')).toBeNull();
    act(() => seeIt([{ isIntersecting: true }]));
    await waitFor(() => expect(list.getAllByRole('img')).toHaveLength(2));
    expect(disconnected).toBeGreaterThan(0);
    vi.unstubAllGlobals();
  });
});

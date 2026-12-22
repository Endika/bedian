import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BoardSummary } from '../../../src/application/board/BoardGateway';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { NO_DOSSIER_VERSION } from '../../../src/application/campaign/dossier/DossierRepository';
import {
  NEXT_WITHOUT_PLACE_MESSAGE,
  SCENE_NOT_NOTED_MESSAGE,
} from '../../../src/application/campaign/play/playMessages';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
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
      {
        id: SCENE_1,
        title: 'La cripta',
        summary: '',
        placeIds: [id(20)],
        npcIds: [],
        treasureIds: [],
      },
      {
        id: SCENE_2,
        title: 'El bosque',
        summary: '',
        placeIds: [id(21)],
        npcIds: [],
        treasureIds: [],
      },
      { id: SCENE_3, title: 'El puente', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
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

const asMode = (t: Awaited<ReturnType<typeof table>>, gmMode: 'humano' | 'copiloto' | 'ia') => {
  const campaigns = t.world.campaignStore.as(USER);
  return {
    campaigns: {
      ...campaigns,
      getSettings: async (campaignId: string) => {
        const settings = await campaigns.getSettings(campaignId);
        return settings.ok ? { ok: true as const, value: { ...settings.value, gmMode } } : settings;
      },
    },
  };
};

const open = (t: Awaited<ReturnType<typeof table>>, extra: Parameters<typeof renderApp>[1] = {}) =>
  renderApp(`/bedian/campanas/${t.world.campaignId}/mesa`, {
    auth: t.world.auth,
    ...asMode(t, 'humano'),
    seats: t.world.seats,
    board: t.gateway,
    dossiers: t.dossiers,
    maps: t.maps,
    ...extra,
  });

const menuButton = (name: 'Máster' | 'Mesa' = 'Máster') => screen.findByRole('button', { name });
const openMenu = async (name: 'Máster' | 'Mesa' = 'Máster') => {
  fireEvent.click(await menuButton(name));
  return within(screen.getByRole('region', { name }));
};
const sceneLine = () => screen.findByText(/^Escena \d+ de \d+$/);
const noScene = async () => {
  await screen.findByRole('application');
  await act(async () => {});
  expect(screen.queryByText(/^Escena \d+ de \d+$/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Ir a la siguiente' })).toBeNull();
};
const next = () => screen.findByRole('button', { name: 'Ir a la siguiente' });

describe('who reads the scenes', () => {
  test('the game master reads the scene the group is in, in the header', async () => {
    open(await table('gm'));

    expect((await sceneLine()).textContent).toBe('Escena 1 de 3');
    expect(screen.getByText('La cripta', { selector: '.table-scene-name' })).toBeTruthy();
    expect(screen.queryByText(/^El grupo está en:/)).toBeNull();
  });

  test.each(['humano', 'copiloto'] as const)('so does one with the AI as %s', async (mode) => {
    const t = await table('gm');
    open(t, asMode(t, mode));
    expect((await sceneLine()).textContent).toBe('Escena 1 de 3');
  });

  test('a player never reads them, nor is the dossier read for them', async () => {
    const t = await table('player');
    let read = 0;
    open(t, {
      dossiers: {
        ...t.dossiers,
        load: (campaignId: string) => {
          read += 1;
          return t.dossiers.load(campaignId);
        },
      },
    });
    await menuButton('Mesa');
    await noScene();
    expect(read).toBe(0);
    const menu = await openMenu('Mesa');
    expect(menu.queryByRole('button', { name: 'Escenas y lugares' })).toBeNull();
    expect(document.querySelector('.table-scene')).toBeNull();
  });

  test('nobody reads them at a table the AI runs, not even its owner', async () => {
    const t = await table('gm');
    open(t, asMode(t, 'ia'));
    await menuButton();
    await noScene();
    const menu = await openMenu();
    expect(menu.queryByRole('button', { name: 'Escenas y lugares' })).toBeNull();
    expect(document.querySelector('.table-scene')).toBeNull();
    expect(screen.queryByText('El bosque', { selector: '.table-header *' })).toBeNull();
  });

  test('a campaign with no dossier has none', async () => {
    open(await table('gm', null, null));
    await noScene();
  });

  test('a dossier without scenes has none', async () => {
    open(await table('gm', dossier({ scenes: [] })));
    await noScene();
  });

  test('a dossier that cannot be read has none', async () => {
    const t = await table('gm');
    open(t, {
      dossiers: {
        ...t.dossiers,
        load: async () => ({ ok: false as const, error: 'network' as const }),
      },
    });
    await noScene();
  });

  test('a map library still loading has none', async () => {
    const t = await table('gm');
    open(t, { maps: { ...t.maps, outline: () => new Promise(() => {}) } });
    await noScene();
  });

  test('the quick game has none', async () => {
    const t = await table('gm');
    renderApp('/bedian/mesa', { auth: t.world.auth, board: t.gateway, dossiers: t.dossiers });
    await screen.findByRole('heading', { level: 1, name: 'Partida rápida' });
    await noScene();
  });

  test('opens on the first scene when the scene the group is in cannot be told', async () => {
    const t = await table('gm');
    open(t, {
      dossiers: {
        ...t.dossiers,
        currentScene: async () => ({ ok: false as const, error: 'network' as const }),
      },
    });
    expect((await sceneLine()).textContent).toBe('Escena 1 de 3');
  });

  test('puts the group where its board is, not in the scene last noted', async () => {
    open(await table('gm', dossier(), SCENE_2));
    expect((await sceneLine()).textContent).toBe('Escena 1 de 3');
    expect(screen.getByText('La cripta', { selector: '.table-scene-name' })).toBeTruthy();
  });

  test('says where the group is when its board comes from no scene, and nothing when it has no board', async () => {
    const t = await table('gm');
    const listed = (change: (summary: BoardSummary) => BoardSummary) => ({
      ...t.gateway,
      listBoards: async (campaignId: string) => {
        const boards = await t.gateway.listBoards(campaignId);
        return boards.ok ? { ok: true as const, value: boards.value.map(change) } : boards;
      },
    });
    open(t, { board: listed((summary) => ({ ...summary, sourceMapId: null })) });
    await sceneLine();
    expect(await screen.findByText('El grupo está en: La cripta')).toBeTruthy();
    cleanup();
    open(t, { board: listed((summary) => ({ ...summary, active: false })) });
    expect((await sceneLine()).textContent).toBe('Escena 1 de 3');
    expect(screen.queryByText(/^El grupo está en:/)).toBeNull();
  });
});

describe('going to the next scene', () => {
  test('takes the table and the group to its first place, notes it and shows the board', async () => {
    const t = await table('gm');
    open(t);
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    fireEvent.click(await next());
    expect(await screen.findByText(/el grupo ha llegado con ella \(1 ficha\)/)).toBeTruthy();
    expect(t.trips).toStrictEqual([MAP_B]);
    expect(await screen.findByText('Escena 2 de 3')).toBeTruthy();
    expect(screen.getByText('El bosque', { selector: '.table-scene-name' })).toBeTruthy();
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
    const current = await t.dossiers.currentScene(t.world.campaignId);
    expect(current.ok && current.value).toBe(SCENE_2);
  });

  test('says where to draw a map when the next scene has no place with one', async () => {
    const t = await table('gm');
    open(t);
    fireEvent.click(await next());
    await screen.findByText('Escena 2 de 3');
    fireEvent.click(await next());
    expect(await screen.findByText(NEXT_WITHOUT_PLACE_MESSAGE)).toBeTruthy();
    expect(t.trips).toStrictEqual([MAP_B]);
  });

  test('is not offered after the last scene, and a second press while going does nothing', async () => {
    const t = await table('gm', dossier({ scenes: dossier().scenes.slice(0, 2) }));
    open(t);
    const button = await next();
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByText(/el grupo ha llegado/);
    expect(t.trips).toStrictEqual([MAP_B]);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Ir a la siguiente' })).toBeNull(),
    );
  });

  test('says so when the scene could not be noted, and still goes', async () => {
    const t = await table('gm');
    open(t, {
      dossiers: {
        ...t.dossiers,
        setCurrentScene: async () => ({ ok: false as const, error: 'network' as const }),
      },
    });
    fireEvent.click(await next());
    expect(await screen.findByText(new RegExp(SCENE_NOT_NOTED_MESSAGE))).toBeTruthy();
    expect(screen.getByText('Escena 1 de 3')).toBeTruthy();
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
    fireEvent.click(await next());
    await waitFor(() =>
      expect(document.querySelector('.table-header-message')?.textContent).not.toBe(''),
    );
    expect(screen.getByRole('application', { name: /^Tablero La cripta/ })).toBeTruthy();
  });

  test('with the AI as copilot or human it places no foes, even where the dossier has them', async () => {
    const t = await table('gm');
    open(t, asMode(t, 'humano'));
    fireEvent.click(await next());
    await screen.findByText(/el grupo ha llegado/);
    expect(
      t.world.fakes
        .get(B)
        ?.store.board.tokens.filter((token) => token.side === 'foe' && token.hidden),
    ).toHaveLength(0);
  });
});

describe('helping the AI game master', () => {
  const help = async (name: 'Máster' | 'Mesa' = 'Máster') => {
    const menu = await openMenu(name);
    await act(() => new Promise((settled) => setTimeout(settled, 50)));
    return menu.queryByRole('button', { name: 'Forzar la siguiente escena' });
  };

  test('the owner has the menu of the game master, reduced, with a section to help', async () => {
    const t = await table('gm');
    open(t, asMode(t, 'ia'));
    const menu = await openMenu();
    expect(menu.getAllByRole('button').map((button) => button.textContent)).toContain(
      'Forzar la siguiente escena',
    );
    expect(menu.getByText('Ayudar al máster')).toBeTruthy();
    expect(menu.getByRole('link', { name: 'Gestionar la partida' })).toBeTruthy();
    expect(menu.queryByRole('button', { name: 'Escenas y lugares' })).toBeNull();
  });

  test('is not offered before the adventure begins, nor to a player', async () => {
    const t = await table('gm', dossier(), null);
    open(t, asMode(t, 'ia'));
    expect(await help()).toBeNull();
    cleanup();
    const player = await table('player');
    open(player, asMode(player, 'ia'));
    expect(await help('Mesa')).toBeNull();
  });

  test('is not offered at the last scene', async () => {
    const t = await table('gm', dossier({ scenes: dossier().scenes.slice(0, 1) }));
    open(t, asMode(t, 'ia'));
    await menuButton();
    await act(async () => {});
    expect(await help()).toBeNull();
  });

  test('warns that it gives away the adventure, and does nothing if the owner thinks better of it', async () => {
    const t = await table('gm');
    open(t, asMode(t, 'ia'));
    const menu = await openMenu();
    const force = await waitFor(() =>
      menu.getByRole('button', { name: 'Forzar la siguiente escena' }),
    );
    fireEvent.click(force);
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(dialog.getByText(/^Esto te desvela parte de la aventura/)).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Mejor no' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await act(async () => {});
    expect(t.trips).toStrictEqual([]);
  });

  test('once confirmed takes the group to the next scene, with the foes of its place, and names no scene', async () => {
    const t = await table('gm');
    open(t, {
      ...asMode(t, 'ia'),
      board: {
        ...t.gateway,
        goToMap: async (campaignId: string, mapId: string) => {
          const went = await t.gateway.goToMap(campaignId, mapId);
          return went.ok ? { ok: true as const, value: { ...went.value, created: true } } : went;
        },
      },
    });
    const menu = await openMenu();
    fireEvent.click(
      await waitFor(() => menu.getByRole('button', { name: 'Forzar la siguiente escena' })),
    );
    const dialog = within(await screen.findByRole('alertdialog'));
    fireEvent.click(dialog.getByRole('button', { name: 'Forzar la siguiente escena' }));
    await waitFor(() => expect(t.trips).toStrictEqual([MAP_B]));
    await screen.findByText(/el grupo ha llegado/);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByText(/^Escena \d/)).toBeNull();
  });
});

describe('the scenes and places of the menu', () => {
  const openList = async (
    t: Awaited<ReturnType<typeof table>>,
    extra: Parameters<typeof renderApp>[1] = {},
  ) => {
    open(t, extra);
    const menu = await openMenu();
    await sceneLine();
    fireEvent.click(menu.getByRole('button', { name: 'Escenas y lugares' }));
    return within(await screen.findByRole('dialog', { name: 'Escenas de la campaña' }));
  };

  test('closes the menu and shows every scene in order with its summary, its places and the mark of the current one', async () => {
    const withSummary = dossier({
      scenes: [
        {
          id: SCENE_1,
          title: 'La cripta',
          summary: 'Huele a humedad.',
          placeIds: [id(20)],
          npcIds: [],
          treasureIds: [],
        },
        {
          id: SCENE_2,
          title: 'El bosque',
          summary: '',
          placeIds: [id(21), id(22)],
          npcIds: [],
          treasureIds: [],
        },
        { id: SCENE_3, title: 'El puente', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
      ],
      places: [place(20, 'Cripta', MAP_A), place(21, 'Claro', MAP_B), place(22, 'Cueva', null)],
    });
    const list = await openList(await table('gm', withSummary));
    expect(screen.getByRole('button', { name: 'Máster' }).getAttribute('aria-expanded')).toBe(
      'false',
    );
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
    const list = await openList(t);
    fireEvent.click(
      list.getByRole('button', { name: /^Llevar al grupo aquí\s+a Claro, escena 2/ }),
    );
    expect(await screen.findByText(/el grupo ha llegado con ella/)).toBeTruthy();
    expect(t.trips).toStrictEqual([MAP_B]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText('Escena 2 de 3')).toBeTruthy();
    const current = await t.dossiers.currentScene(t.world.campaignId);
    expect(current.ok && current.value).toBe(SCENE_2);
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
  });

  test('closes with its button or Escape, and the keyboard goes back to the button of the menu', async () => {
    const list = await openList(await table('gm'));
    const opener = screen.getByRole('button', { name: 'Máster' });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter' });
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(list.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole('button', { name: 'Escenas y lugares' }));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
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

describe('preparing the encounter', () => {
  const offered = async () => {
    const menu = await openMenu();
    await sceneLine();
    return menu;
  };

  test('offers it in the menu for the place the table is on, once the group is in the scene', async () => {
    open(await table('gm'));
    const menu = await offered();
    expect(
      await menu.findByRole('button', { name: /^Preparar el encuentro: Emboscada/ }),
    ).toBeTruthy();
  });

  test('puts the foes on the board, hidden, and says so', async () => {
    const t = await table('gm');
    open(t);
    const menu = await offered();
    fireEvent.click(await menu.findByRole('button', { name: /^Preparar el encuentro/ }));
    expect(await screen.findByText('Encuentro preparado: 2 × Goblin, ocultos.')).toBeTruthy();
    const foes = t.world.fakes
      .get(A)
      ?.store.board.tokens.filter((token) => token.side === 'foe' && token.hidden);
    expect(foes).toHaveLength(2);
  });

  test('says which foes it could not place when the bestiary cannot be had', async () => {
    open(await table('gm'), {
      compendium: {
        ...createFakeCompendium(),
        monsters: async () => {
          throw new Error('offline');
        },
      },
    });
    const menu = await offered();
    fireEvent.click(await menu.findByRole('button', { name: /^Preparar el encuentro/ }));
    expect(await screen.findByText('No están en el bestiario: 2 × goblin.')).toBeTruthy();
  });

  test('shows the title of each only when the place has several', async () => {
    const hidden = (button: HTMLElement) => button.querySelector('span')?.className;
    open(await table('gm'));
    const alone = await offered();
    expect(hidden(await alone.findByRole('button', { name: /^Preparar el encuentro/ }))).toBe(
      'visually-hidden',
    );
    cleanup();
    const second = { ...FOES, id: id(31), title: 'Refuerzos' };
    open(await table('gm', dossier({ encounters: [FOES, second] })));
    const menu = await offered();
    await menu.findByRole('button', { name: /^Preparar el encuentro: Emboscada/ });
    expect(
      menu
        .getAllByRole('button', { name: /^Preparar el encuentro/ })
        .map((button) => hidden(button)),
    ).toStrictEqual(['', '']);
  });
});

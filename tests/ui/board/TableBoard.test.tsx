import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../../src/application/auth/messages';
import type { ViewAnswer } from '../../../src/application/board/BoardGateway';
import { paintEdge } from '../../../src/application/board/editor/EditorCommand';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import { rememberedBoardKey } from '../../../src/application/board/table/boardChoice';
import { GM_EMPTY_LEAD, PLAYER_EMPTY } from '../../../src/ui/board/TableBoard';
import { BACKGROUND_UNREADABLE_MESSAGE } from '../../../src/ui/maps/useBackgroundImage';
import { openMap, withWall } from '../../domain/board/moveFixtures';
import { createFakeAssetGatewayStore } from '../../fakes/fakeAssetGateway';
import { combatView, createFakeCombat, entry } from '../../fakes/fakeCombatGateway';
import { createFakeGameLog } from '../../fakes/fakeGameLog';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { type Call, recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const B = 'b0000000-0000-4000-8000-00000000000b';

let ctx = recordingContext();
let loads = 0;
let failLoads = false;

class FakeImage {
  naturalWidth = 1000;
  naturalHeight = 800;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_: string) {
    loads += 1;
    queueMicrotask(() => (failLoads ? this.onerror?.() : this.onload?.()));
  }
}

beforeEach(() => {
  localStorage.clear();
  ctx = recordingContext();
  loads = 0;
  failLoads = false;
  vi.stubGlobal('Image', FakeImage);
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'hidden');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(world: TableWorld, extra: Parameters<typeof renderApp>[1] = {}) {
  return renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    ...extra,
  });
}

const cripta = { id: A, name: 'La cripta' };
const bosque = { id: B, name: 'El bosque' };
const stage = () => document.querySelector('.table-board-stage');
const summary = () => document.querySelector('.visually-hidden[id^="board-summary"]')?.textContent;

describe('the route', () => {
  test('a campaign has its own table, with the board and the dice together', async () => {
    const world = await tableWorld('gm', [cripta]);
    open(world);
    expect(
      await screen.findByRole('application', { name: /^Tablero La cripta, 8 por 8/ }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Bandeja de dados' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'La cripta' })).toBeNull();
    const settings = screen.getByRole('link', { name: 'Ajustes de la mesa' });
    expect(settings.getAttribute('href')).toBe(`/bedian/campanas/${world.campaignId}/ajustes`);
  });

  test('the sandbox at /mesa shows its boards too, and with none it says what to do', async () => {
    const auth = (await tableWorld('gm', [])).auth;
    const world = await tableWorld('gm', []);
    renderApp('/bedian/mesa', { auth, board: world.gateway });
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Empieza la partida' }),
    ).toBeTruthy();
    expect(world.gateway.lists).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: GM_EMPTY_LEAD })).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Partida rápida' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ajustes de la mesa' }).getAttribute('href')).toBe(
      '/bedian/mesa/ajustes',
    );
  });

  test('without a board the game master is sent to the library and a player is told to wait', async () => {
    const gm = await tableWorld('gm', []);
    open(gm);
    const link = await screen.findByRole('link', { name: GM_EMPTY_LEAD });
    expect(link.getAttribute('href')).toBe('/bedian/mapas');
    expect(link.parentElement?.textContent).toBe(`${GM_EMPTY_LEAD}.`);
    expect(screen.queryByText(PLAYER_EMPTY)).toBeNull();
    cleanup();
    const player = await tableWorld('player', []);
    open(player);
    expect(await screen.findByText(PLAYER_EMPTY)).toBeTruthy();
    expect(PLAYER_EMPTY).toBe('El máster aún no ha preparado la mesa.');
    expect(screen.queryByRole('link', { name: GM_EMPTY_LEAD })).toBeNull();
  });

  test('says nothing about an empty table until it is known what the person is', async () => {
    const world = await tableWorld('gm', []);
    const campaigns = world.campaignStore.as(USER);
    let release: () => void = () => {};
    const settings = new Promise<void>((resolve) => {
      release = resolve;
    });
    open(world, {
      campaigns: {
        ...campaigns,
        getSettings: async (id) => {
          await settings;
          return campaigns.getSettings(id);
        },
      },
    });
    await waitFor(() => expect(world.gateway.lists).toBeGreaterThan(0));
    expect(screen.queryByText(PLAYER_EMPTY)).toBeNull();
    expect(screen.queryByRole('link', { name: GM_EMPTY_LEAD })).toBeNull();
    release();
    expect(await screen.findByRole('link', { name: GM_EMPTY_LEAD })).toBeTruthy();
  });
});

describe('the view the person gets', () => {
  test('a gm looks from the master, a whole board', async () => {
    const world = await tableWorld('gm', [cripta]);
    open(world);
    await screen.findByRole('application');
    expect(world.gateway.views[0]).toStrictEqual({ boardId: A, viewer: 'gm' });
  });

  test('a player asks for the view of the party', async () => {
    const world = await tableWorld('player', [cripta]);
    open(world);
    await screen.findByRole('application');
    expect(world.gateway.views[0]).toStrictEqual({ boardId: A, viewer: 'party' });
  });

  test('is described in words: the map and who is in sight, with their side', async () => {
    const world = await tableWorld('player', [cripta]);
    open(world);
    await screen.findByRole('application');
    expect(summary()).toBe(
      'Tablero «La cripta». Mapa de 8 por 8 casillas: 2 fichas. Niebla desactivada. A la vista: Aldara (Del grupo), Orco (Hostil).',
    );
    const canvas = screen.getByRole('application');
    const [summaryId] = (canvas.getAttribute('aria-describedby') as string).split(' ');
    expect(document.getElementById(summaryId as string)).toBe(
      document.querySelector('[id^="board-summary"]'),
    );
  });

  test('waits with a message until the view comes', async () => {
    const world = await tableWorld('gm', [cripta]);
    const pending = world.gateway.holdViews();
    open(world);
    expect(await screen.findByText('Abriendo el tablero…')).toBeTruthy();
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(screen.queryByRole('application')).toBeNull();
  });

  test('with fog, only what the party sees of the foes is on the board', async () => {
    let map = { ...openMap(8, 8), fog: true };
    for (let x = 0; x < 8; x++) map = withWall(map, { x, y: 2 }, { x, y: 3 });
    const world = await tableWorld('player', [
      {
        ...cripta,
        map: {
          ...map,
          lights: [
            {
              id: 'l',
              x: 1,
              y: 1,
              brightFeet: 20,
              dimFeet: 10,
              color: '#ffcc66',
              flicker: 'torch',
              tokenId: null,
            },
          ],
        },
      },
    ]);
    open(world);
    await screen.findByRole('application');
    expect(summary()).toContain('A la vista: Aldara (Del grupo).');
    expect(summary()).not.toContain('Orco');
  });
});

describe('the boards of a table', () => {
  test('with several, one is picked and the choice is kept for the next visit', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    const first = open(world);
    const picker = (await screen.findByRole('combobox', { name: 'Tablero' })) as HTMLSelectElement;
    expect(picker.value).toBe(A);
    expect(screen.queryByRole('heading', { level: 2, name: 'La cripta' })).toBeNull();
    fireEvent.change(picker, { target: { value: B } });
    await waitFor(() => expect(world.gateway.views.at(-1)?.boardId).toBe(B));
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
    expect(localStorage.getItem(rememberedBoardKey(world.campaignId))).toBe(B);
    first.view.unmount();
    open(world);
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
    expect((screen.getByRole('combobox', { name: 'Tablero' }) as HTMLSelectElement).value).toBe(B);
  });

  test('a remembered board that is gone gives way to the first one', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    localStorage.setItem(rememberedBoardKey(world.campaignId), 'gone');
    open(world);
    expect(await screen.findByRole('application', { name: /^Tablero La cripta/ })).toBeTruthy();
  });

  test('another table keeps its own choice', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    localStorage.setItem(rememberedBoardKey('other-campaign'), B);
    open(world);
    expect(await screen.findByRole('application', { name: /^Tablero La cripta/ })).toBeTruthy();
  });

  test('a new board shows up on the next refresh, and the open one stays', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const world = await tableWorld('gm', [cripta, bosque]);
    world.gateway.setBoards([
      { id: A, name: 'La cripta', version: 7, createdAt: '', active: true },
    ]);
    open(world);
    await screen.findByRole('application');
    expect(screen.queryByRole('combobox', { name: 'Tablero' })).toBeNull();
    world.gateway.setBoards([
      { id: A, name: 'La cripta', version: 7, createdAt: '', active: true },
      { id: B, name: 'El bosque', version: 1, createdAt: '', active: false },
    ]);
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(await screen.findByRole('combobox', { name: 'Tablero' })).toBeTruthy();
    expect(screen.getByRole('application', { name: /^Tablero La cripta/ })).toBeTruthy();
  });

  test('a board that is taken away from under the person gives way to what is left', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const world = await tableWorld('player', [cripta]);
    open(world);
    await screen.findByRole('application');
    world.gateway.setBoards([]);
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(await screen.findByText(PLAYER_EMPTY)).toBeTruthy();
    expect(screen.queryByRole('application')).toBeNull();
  });
});

describe('what goes wrong', () => {
  test('a list that cannot be read says so in the voice of the table, and can be tried again', async () => {
    const world = await tableWorld('gm', [cripta]);
    world.gateway.failList({ ok: false, error: 'network' });
    open(world);
    const message = await screen.findByText(NETWORK_MESSAGE);
    world.gateway.failList(null);
    fireEvent.click(
      within(message.parentElement as HTMLElement).getByRole('button', { name: 'Reintentar' }),
    );
    expect(await screen.findByRole('application')).toBeTruthy();
    expect(screen.queryByText(NETWORK_MESSAGE)).toBeNull();
  });

  test('a list that fails on a refresh keeps the boards and tells it, and the next one clears it', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const world = await tableWorld('gm', [cripta]);
    open(world);
    await screen.findByRole('application');
    world.gateway.failList({ ok: false, error: 'network' });
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(await screen.findByText(NETWORK_MESSAGE)).toBeTruthy();
    expect(screen.getByRole('application')).toBeTruthy();
    world.gateway.failList(null);
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(screen.queryByText(NETWORK_MESSAGE)).toBeNull();
  });

  test('a board that cannot be opened says why and can be tried again', async () => {
    const world = await tableWorld('player', [cripta]);
    world.gateway.failViews({ ok: false, error: 'board_not_found' });
    open(world);
    const alert = await screen.findByText(
      'Este tablero se ha esfumado, o no es de tu mesa: no lo encontramos.',
    );
    world.gateway.failViews(null);
    fireEvent.click(
      within(alert.parentElement as HTMLElement).getByRole('button', { name: 'Reintentar' }),
    );
    expect(await screen.findByRole('application')).toBeTruthy();
    expect(screen.queryByText(/se ha esfumado/)).toBeNull();
  });

  test('a refresh that fails keeps the board and tells it, and the next one that works clears it', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const world = await tableWorld('gm', [cripta]);
    open(world);
    await screen.findByRole('application');
    world.gateway.failViews({ ok: false, error: 'network' });
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(await screen.findByText(NETWORK_MESSAGE)).toBeTruthy();
    expect(screen.getByRole('application')).toBeTruthy();
    world.gateway.failViews(null);
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(screen.queryByText(NETWORK_MESSAGE)).toBeNull();
  });

  test.each([
    ['shows', true],
    ['does not show', false],
  ])('a map over its picture %s the grid of Bedian when the map says so', async (_, gridShown) => {
    const asset = 'b0000000-0000-4000-8000-000000000042';
    const files = createFakeAssetGatewayStore();
    files.store.seed({ id: asset, owner_id: USER, width: 1000, height: 800 });
    const map = { ...openMap(8, 8), fog: false, gridShown, background: { assetId: asset } };
    const world = await tableWorld('gm', [{ ...cripta, map }]);
    open(world, { assets: files.as(USER) });
    await waitFor(() => expect(loads).toBe(1));
    const cased = () =>
      ctx.calls.filter(
        (call) => call.name === 'stroke' && call.lineWidth === 3 && call.alpha === 0.4,
      ).length;
    await waitFor(() =>
      expect(
        ctx.calls.some((call) => call.name === 'drawImage' && call.args[0] instanceof FakeImage),
      ).toBe(true),
    );
    expect(cased() > 0).toBe(gridShown);
  });

  test.each([
    ['draws', true],
    ['does not draw', false],
  ])('a map over its picture %s its walls and keeps its doors', async (_, wallsShown) => {
    const asset = 'b0000000-0000-4000-8000-000000000042';
    const files = createFakeAssetGatewayStore();
    files.store.seed({ id: asset, owner_id: USER, width: 1000, height: 800 });
    const edges = paintEdge(
      paintEdge(openMap(8, 8), { axis: 'horizontal', index: 9 }, { kind: 'wall' }),
      { axis: 'horizontal', index: 11 },
      { kind: 'door', state: 'closed' },
    );
    const map = { ...edges, fog: false, wallsShown, background: { assetId: asset } };
    const world = await tableWorld('gm', [{ ...cripta, map }]);
    open(world, { assets: files.as(USER) });
    await waitFor(() => expect(loads).toBe(1));
    await waitFor(() =>
      expect(
        ctx.calls.some((call) => call.name === 'drawImage' && call.args[0] instanceof FakeImage),
      ).toBe(true),
    );
    const afterPicture = () =>
      ctx.calls.slice(
        ctx.calls.findIndex(
          (call) => call.name === 'drawImage' && call.args[0] instanceof FakeImage,
        ),
      );
    await waitFor(() => expect(afterPicture().some((call) => call.name === 'arc')).toBe(true));
    const wallCases = afterPicture().filter(
      (call) => call.name === 'stroke' && call.lineWidth >= 6,
    );
    expect(wallCases.length > 0).toBe(wallsShown);
  });

  test('a map with no picture shows its grid even when it says to hide it', async () => {
    const map = { ...openMap(8, 8), fog: false, gridShown: false };
    const world = await tableWorld('gm', [{ ...cripta, map }]);
    open(world);
    await screen.findByRole('application');
    await waitFor(() =>
      expect(ctx.calls.some((call) => call.name === 'stroke' && call.lineWidth === 1)).toBe(true),
    );
  });

  test('a background that cannot be opened says so, and trying again loads it', async () => {
    failLoads = true;
    const asset = 'b0000000-0000-4000-8000-000000000042';
    const files = createFakeAssetGatewayStore();
    files.store.seed({ id: asset, owner_id: USER, width: 1000, height: 800 });
    const map = { ...openMap(8, 8), fog: false, background: { assetId: asset } };
    const world = await tableWorld('gm', [{ ...cripta, map }]);
    open(world, { assets: files.as(USER) });
    expect(
      await screen.findByText(new RegExp(BACKGROUND_UNREADABLE_MESSAGE.slice(0, 30))),
    ).toBeTruthy();
    failLoads = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar con el fondo' }));
    await waitFor(() => expect(loads).toBe(2));
    await waitFor(() => expect(screen.queryByText(/No se ha podido abrir/)).toBeNull());
  });
});

describe('the newest view', () => {
  const answered = async (world: TableWorld, version: number, label: string) => {
    const reply = await (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>)
      .as(USER)
      .viewAs({ boardId: A, viewer: 'party' });
    if (!reply.ok) throw new Error('no view');
    const value: ViewAnswer = {
      ...reply.value,
      version,
      tokens: reply.value.tokens.map((token) => ({ ...token, label })),
    };
    return { ok: true as const, value };
  };

  /** Coming back to the tab asks again at once. */
  const askAgain = () =>
    act(async () => void document.dispatchEvent(new Event('visibilitychange')));

  test('is kept when an older answer comes back late', async () => {
    const world = await tableWorld('gm', [cripta]);
    const pending = world.gateway.holdViews();
    open(world);
    await waitFor(() => expect(pending).toHaveLength(1));
    await askAgain();
    expect(pending).toHaveLength(2);
    const newer = await answered(world, 9, 'Nueva');
    const older = await answered(world, 8, 'Vieja');
    await act(async () => pending[1]?.settle(newer));
    await waitFor(() => expect(summary()).toContain('Nueva (Del grupo)'));
    await act(async () => pending[0]?.settle(older));
    expect(summary()).toContain('Nueva (Del grupo)');
    expect(summary()).not.toContain('Vieja');
  });

  test('a later answer with a higher version replaces the one on screen', async () => {
    const world = await tableWorld('gm', [cripta]);
    const pending = world.gateway.holdViews();
    open(world);
    await waitFor(() => expect(pending).toHaveLength(1));
    await act(async () => pending[0]?.settle(await answered(world, 8, 'Primera')));
    await waitFor(() => expect(summary()).toContain('Primera (Del grupo)'));
    await askAgain();
    await act(async () => pending[1]?.settle(await answered(world, 9, 'Segunda')));
    await waitFor(() => expect(summary()).toContain('Segunda (Del grupo)'));
  });

  test('an answer from a board the person has left changes nothing', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    const pending = world.gateway.holdViews();
    open(world);
    const picker = (await screen.findByRole('combobox', { name: 'Tablero' })) as HTMLSelectElement;
    await waitFor(() => expect(pending).toHaveLength(1));
    fireEvent.change(picker, { target: { value: B } });
    await waitFor(() => expect(pending).toHaveLength(2));
    await act(async () => pending[0]?.settle(await answered(world, 7, 'Aldara')));
    expect(screen.queryByRole('application')).toBeNull();
    await act(async () => pending[1]?.settle(await answered(world, 7, 'Aldara')));
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
  });
});

describe('the refresh', () => {
  const hide = (hidden: boolean) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  };

  test('asks again every five seconds while the page is on screen', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const world = await tableWorld('gm', [cripta]);
    open(world);
    await screen.findByRole('application');
    const before = world.gateway.views.length;
    await act(async () => void (await vi.advanceTimersByTimeAsync(4999)));
    expect(world.gateway.views).toHaveLength(before);
    await act(async () => void (await vi.advanceTimersByTimeAsync(1)));
    expect(world.gateway.views).toHaveLength(before + 1);
    await act(async () => void (await vi.advanceTimersByTimeAsync(10000)));
    expect(world.gateway.views).toHaveLength(before + 3);
  });

  test('stops while the tab is hidden, and asks at once when it is back', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const world = await tableWorld('gm', [cripta]);
    open(world);
    await screen.findByRole('application');
    await act(async () => hide(true));
    const hiddenAt = world.gateway.views.length;
    await act(async () => void (await vi.advanceTimersByTimeAsync(20000)));
    expect(world.gateway.views).toHaveLength(hiddenAt);
    await act(async () => hide(false));
    expect(world.gateway.views).toHaveLength(hiddenAt + 1);
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(world.gateway.views).toHaveLength(hiddenAt + 2);
  });

  test('stops when the page is left', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const world = await tableWorld('gm', [cripta]);
    const shown = open(world);
    await screen.findByRole('application');
    shown.view.unmount();
    const left = world.gateway.views.length;
    await act(async () => void (await vi.advanceTimersByTimeAsync(20000)));
    expect(world.gateway.views).toHaveLength(left);
    expect(world.gateway.lists).toBeLessThan(3);
  });
});

describe('the view of the board', () => {
  const frames: (() => void)[] = [];
  const copies = (calls: Call[]) =>
    calls.filter((c) => c.name === 'drawImage' && c.composite === 'source-over');

  beforeEach(() => {
    frames.length = 0;
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
      frames.push(() => run(0));
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  const paint = () => {
    for (const run of frames.splice(0)) run();
  };

  test('the button to centre is there only for someone with a token of their own', async () => {
    const world = await tableWorld('gm', [cripta]);
    open(world);
    await screen.findByRole('application');
    expect(screen.getByRole('button', { name: 'Centrar en mi ficha' })).toBeTruthy();
    cleanup();
    const stranger = await tableWorld('gm', [cripta]);
    stranger.fakes.get(A)?.store.board.tokens.forEach((token) => {
      token.ownerId = 'someone-else';
    });
    open(stranger);
    await screen.findByRole('application');
    expect(screen.queryByRole('button', { name: 'Centrar en mi ficha' })).toBeNull();
  });

  test('centring puts the token in the middle of the screen', async () => {
    const world = await tableWorld('player', [cripta]);
    open(world);
    await screen.findByRole('application');
    paint();
    const zoom = screen.getByRole('status', { hidden: true, name: 'Zoom' }).textContent;
    expect(zoom).toBeTruthy();
    ctx.calls.length = 0;
    fireEvent.click(screen.getByRole('button', { name: 'Centrar en mi ficha' }));
    paint();
    const cellPx = fitView({ width: 8, height: 8 }, { width: 800, height: 600 }, NO_INSET).cellPx;
    const [, x, y] = copies(ctx.calls).at(-1)?.args ?? [];
    expect(x).toBe(Math.round((400 - 1.5 * cellPx) * 1) / 1);
    expect(y).toBe(Math.round(300 - 1.5 * cellPx));
  });

  describe('on a small screen', () => {
    const large = { ...openMap(30, 30), fog: false };
    const resizeTo = (width: number, height: number) => {
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width);
      vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(height);
    };
    const lastCopy = () => copies(ctx.calls).at(-1)?.args ?? [];
    const phone = (narrow: boolean) =>
      vi.spyOn(window, 'matchMedia').mockImplementation(
        (query) =>
          ({
            matches: narrow && query === '(max-width: 40rem)',
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
          }) as unknown as MediaQueryList,
      );
    beforeEach(() => void phone(true));

    test('starts on the own token at a readable zoom', async () => {
      resizeTo(320, 560);
      const world = await tableWorld('player', [{ ...cripta, map: large }]);
      open(world);
      await screen.findByRole('application');
      expect(screen.getByLabelText('Zoom').textContent).toBe('100 %');
      await waitFor(() => {
        paint();
        expect(lastCopy().slice(1, 3)).toStrictEqual([160 - 1.5 * 32, 280 - 1.5 * 32]);
      });
    });

    test('shows the whole map when it comes out readable', async () => {
      const world = await tableWorld('player', [cripta]);
      open(world);
      await screen.findByRole('application');
      const fitted = fitView({ width: 8, height: 8 }, { width: 800, height: 600 }, NO_INSET);
      expect(screen.getByLabelText('Zoom').textContent).toBe(
        `${Math.round((fitted.cellPx / 32) * 100)} %`,
      );
    });

    test('keeps the zoom when only the height changes, as the bar of the browser does', async () => {
      resizeTo(320, 560);
      const world = await tableWorld('player', [{ ...cripta, map: large }]);
      open(world);
      await screen.findByRole('application');
      fireEvent.click(screen.getByRole('button', { name: 'Acercar' }));
      resizeTo(320, 480);
      await act(async () => void window.dispatchEvent(new Event('resize')));
      expect(screen.getByLabelText('Zoom').textContent).toBe('125 %');
    });

    test('is the whole map fitted once, as ever, on a wide screen', async () => {
      phone(false);
      resizeTo(1280, 800);
      const world = await tableWorld('player', [{ ...cripta, map: large }]);
      open(world);
      await screen.findByRole('application');
      const fitted = fitView({ width: 30, height: 30 }, { width: 1280, height: 800 }, NO_INSET);
      expect(screen.getByLabelText('Zoom').textContent).toBe(
        `${Math.round((fitted.cellPx / 32) * 100)} %`,
      );
    });

    test('goes back to the token when the screen changes size', async () => {
      resizeTo(320, 560);
      const world = await tableWorld('player', [{ ...cripta, map: large }]);
      open(world);
      await screen.findByRole('application');
      fireEvent.click(screen.getByRole('button', { name: 'Acercar' }));
      expect(screen.getByLabelText('Zoom').textContent).toBe('125 %');
      resizeTo(360, 640);
      await act(async () => void window.dispatchEvent(new Event('resize')));
      paint();
      expect(screen.getByLabelText('Zoom').textContent).toBe('100 %');
      const [, x, y] = lastCopy();
      expect(x).toBe(180 - 1.5 * 32);
      expect(y).toBe(320 - 1.5 * 32);
    });
  });

  test('the zoom buttons step, fit and stop at the limits', async () => {
    const world = await tableWorld('player', [cripta]);
    open(world);
    await screen.findByRole('application');
    const readout = () => screen.getByLabelText('Zoom').textContent;
    const fitted = readout();
    fireEvent.click(screen.getByRole('button', { name: 'Acercar' }));
    expect(readout()).not.toBe(fitted);
    fireEvent.click(screen.getByRole('button', { name: 'Ver todo el tablero' }));
    expect(readout()).toBe(fitted);
    for (let step = 0; step < 20; step++)
      fireEvent.click(screen.getByRole('button', { name: 'Alejar' }));
    expect(screen.getByRole('button', { name: 'Alejar' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
    for (let step = 0; step < 30; step++)
      fireEvent.click(screen.getByRole('button', { name: 'Acercar' }));
    expect(screen.getByRole('button', { name: 'Acercar' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: 'Alejar' }).getAttribute('aria-disabled')).toBeNull();
    expect(stage()).toBeTruthy();
  });
});

describe('looking from another place', () => {
  const lookFrom = (name: string) =>
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), {
      target: { value: name },
    });
  const options = () =>
    within(screen.getByRole('combobox', { name: 'Ver como' }))
      .getAllByRole('option')
      .map((option) => [option.getAttribute('value'), option.textContent]);

  const initial = () => document.querySelector('.table-board-eye-initial')?.textContent;

  test('says in the icon where the master is looking from', async () => {
    const world = await tableWorld('gm', [cripta]);
    await world.seat('ben', 'Bran', 'Ben');
    open(world);
    await screen.findByRole('application');
    expect(initial()).toBe('M');
    lookFrom('party');
    await waitFor(() => expect(initial()).toBe('G'));
  });

  async function withHiddenFoe() {
    const world = await tableWorld('gm', [cripta]);
    await world.seat('ben', 'Bran', 'Ben');
    const fake = world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>;
    await fake.as(USER).place({
      boardId: A,
      version: 7,
      token: {
        label: 'Sombra',
        side: 'foe',
        category: 'medium',
        x: 6,
        y: 6,
        speedFeet: 30,
        hidden: true,
      },
    });
    return world;
  }

  test('a gm may choose the master, the party or each person with a character', async () => {
    const world = await tableWorld('gm', [cripta]);
    await world.seat('ben', 'Bran', 'Ben');
    open(world);
    await screen.findByRole('application');
    await waitFor(() => expect(options()).toHaveLength(3));
    expect(options()).toStrictEqual([
      ['gm', 'Máster'],
      ['party', 'El grupo'],
      ['ben', 'Bran (Ben)'],
    ]);
    expect((screen.getByRole('combobox', { name: 'Ver como' }) as HTMLSelectElement).value).toBe(
      'gm',
    );
  });

  describe('the combat lines of the chat', () => {
    const FOE = 'a0000000-0000-4000-8000-0000000000f1';
    const TWIN = 'b0000000-0000-4000-8000-0000000000e1';

    async function withTwinLines(role: 'gm' | 'player') {
      const world = await tableWorld(role, [cripta]);
      const log = createFakeGameLog();
      log.seat(world.campaignId, USER, role);
      const common = {
        campaignId: world.campaignId,
        actor: { kind: 'ai_gm' },
        kind: 'combat_roll',
        audienceUserId: null,
        requestKey: null,
      } as const;
      const roll = (who: unknown, visibility: 'all' | 'gm') =>
        log.store.append({
          ...common,
          visibility,
          body: {
            roll_id: 'r1',
            what: 'attack',
            who,
            spec: '1d20+4',
            total: 17,
            twin: TWIN,
          },
        } as never);
      await roll({ token_id: FOE, name: 'Orco' }, 'gm');
      await roll(null, 'all');
      return { world, log };
    }

    test('the master reads the true one from the master place and the one of the party from the party', async () => {
      const { world, log } = await withTwinLines('gm');
      open(world, { gameLog: log.as(USER) });
      await screen.findByRole('application');
      await screen.findByText(/ataca: 17/);
      expect(screen.getByText('Orco')).toBeTruthy();
      expect(screen.queryByText('Desconocido')).toBeNull();
      lookFrom('party');
      await screen.findByText('Desconocido');
      expect(screen.queryByText('Orco')).toBeNull();
      lookFrom('gm');
      await screen.findByText('Orco');
      expect(screen.queryByText('Desconocido')).toBeNull();
    });

    test('a player reads the one of the party', async () => {
      const { world, log } = await withTwinLines('player');
      open(world, { gameLog: log.as(USER) });
      await screen.findByRole('application');
      await screen.findByText('Desconocido');
      expect(screen.queryByText('Orco')).toBeNull();
    });
  });

  test('a player has no way to choose', async () => {
    const world = await tableWorld('player', [cripta]);
    open(world);
    await screen.findByRole('application');
    expect(screen.queryByRole('combobox', { name: 'Ver como' })).toBeNull();
  });

  test('the master sees the hidden token and the party does not', async () => {
    const world = await withHiddenFoe();
    open(world);
    await screen.findByRole('application');
    await waitFor(() => expect(summary()).toContain('Sombra (Hostil, oculta)'));
    lookFrom('party');
    await waitFor(() =>
      expect(world.gateway.views.at(-1)).toStrictEqual({ boardId: A, viewer: 'party' }),
    );
    await waitFor(() => expect(summary()).not.toContain('Sombra'));
    lookFrom('gm');
    await waitFor(() => expect(summary()).toContain('Sombra (Hostil, oculta)'));
  });

  test('a person is asked for by their id', async () => {
    const world = await withHiddenFoe();
    open(world);
    await screen.findByRole('application');
    await waitFor(() => expect(options()).toHaveLength(3));
    lookFrom('ben');
    await waitFor(() =>
      expect(world.gateway.views.at(-1)).toStrictEqual({ boardId: A, viewer: 'ben' }),
    );
  });

  test('the board stays on screen while the new view comes', async () => {
    const world = await tableWorld('gm', [cripta]);
    open(world);
    await screen.findByRole('application');
    const pending = world.gateway.holdViews();
    lookFrom('party');
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(screen.getByRole('application')).toBeTruthy();
    expect(screen.queryByText('Abriendo el tablero…')).toBeNull();
  });

  test('an answer for the place the person left changes nothing', async () => {
    const world = await withHiddenFoe();
    open(world);
    await screen.findByRole('application');
    const pending = world.gateway.holdViews();
    lookFrom('party');
    await waitFor(() => expect(pending).toHaveLength(1));
    const fake = world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>;
    const master = await fake.as(USER).viewAs({ boardId: A, viewer: 'gm' });
    const party = await fake.as(USER).viewAs({ boardId: A, viewer: 'party' });
    await act(async () => pending[0]?.settle(party));
    await waitFor(() => expect(summary()).not.toContain('Sombra'));
    lookFrom('gm');
    await waitFor(() => expect(pending).toHaveLength(2));
    lookFrom('party');
    await waitFor(() => expect(pending).toHaveLength(3));
    await act(async () => pending[2]?.settle(party));
    await act(async () => pending[1]?.settle(master));
    expect(summary()).not.toContain('Sombra');
  });
});

describe('the board the group plays on', () => {
  const picker = () => screen.getByRole('combobox', { name: 'Tablero' }) as HTMLSelectElement;
  const optionNames = () => [...picker().options].map((option) => option.textContent);

  test('the game master finds it marked in the picker and is told the group plays there', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    expect(optionNames()).toStrictEqual(['La cripta (activo)', 'El bosque']);
    expect(screen.queryByText(/Estás viendo/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Llevar al grupo aquí' })).toBeNull();
  });

  test('on another board it offers to take the group there, and once done the mark moves', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    fireEvent.change(picker(), { target: { value: B } });
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
    expect(
      screen.getByText('Estás viendo «El bosque»: el grupo juega en otro tablero.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Llevar al grupo aquí' }));
    expect(await screen.findByText(/El grupo juega ahora en «El bosque»/)).toBeTruthy();
    expect(world.gateway.activations).toStrictEqual([B]);
    await waitFor(() => expect(optionNames()).toStrictEqual(['La cripta', 'El bosque (activo)']));
    expect(screen.queryByText(/Estás viendo/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Llevar al grupo aquí' })).toBeNull();
  });

  test('a single board that is not active has its button too, with a line that says it', async () => {
    const world = await tableWorld('gm', [cripta]);
    world.gateway.setBoards([
      { id: A, name: 'La cripta', version: 7, createdAt: '', active: false },
    ]);
    open(world);
    expect(
      await screen.findByText('Estás viendo «La cripta»: el grupo no juega en ningún tablero.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Llevar al grupo aquí' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Tablero' })).toBeNull();
  });

  test('a refusal is told, and the group stays where it was', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    fireEvent.change(picker(), { target: { value: B } });
    await screen.findByRole('application', { name: /^Tablero El bosque/ });
    world.fakes.get(B)?.store.failNextActivate('unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Llevar al grupo aquí' }));
    expect(await screen.findByText(UNKNOWN_MESSAGE)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Llevar al grupo aquí' })).toBeTruthy();
    expect(optionNames()).toStrictEqual(['La cripta (activo)', 'El bosque']);
  });

  test('while it is being done a second press does nothing', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    fireEvent.change(picker(), { target: { value: B } });
    await screen.findByRole('application', { name: /^Tablero El bosque/ });
    const button = screen.getByRole('button', { name: 'Llevar al grupo aquí' });
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByText(/El grupo juega ahora/);
    expect(world.gateway.activations).toStrictEqual([B]);
  });

  test('the notice is there from the start, empty, and only its words change when the group is taken', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    const notice = document.querySelector('.table-board-notice') as HTMLElement;
    expect(notice.getAttribute('role')).toBe('status');
    expect(notice.textContent).toBe('');
    fireEvent.change(picker(), { target: { value: B } });
    await screen.findByRole('application', { name: /^Tablero El bosque/ });
    fireEvent.click(screen.getByRole('button', { name: 'Llevar al grupo aquí' }));
    await waitFor(() => expect(notice.textContent).toMatch(/El grupo juega ahora en «El bosque»/));
    expect(document.querySelector('.table-board-notice')).toBe(notice);
    fireEvent.change(picker(), { target: { value: A } });
    await waitFor(() => expect(notice.textContent).toBe(''));
  });

  test('the keyboard goes to the notice when the button it pressed goes, with several boards too', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    fireEvent.change(picker(), { target: { value: B } });
    await screen.findByRole('application', { name: /^Tablero El bosque/ });
    const button = screen.getByRole('button', { name: 'Llevar al grupo aquí' });
    button.focus();
    fireEvent.click(button);
    await waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector('.table-board-notice')),
    );
  });

  test('with a single board the keyboard goes to the notice too, which can be focused for that', async () => {
    const world = await tableWorld('gm', [cripta]);
    world.gateway.setBoards([
      { id: A, name: 'La cripta', version: 7, createdAt: '', active: false },
    ]);
    open(world);
    const button = await screen.findByRole('button', { name: 'Llevar al grupo aquí' });
    button.focus();
    fireEvent.click(button);
    await waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector('.table-board-notice')),
    );
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1');
  });

  test('the game master of a table with no active board is told what to do, and a player is not', async () => {
    const gm = await tableWorld('gm', [cripta, bosque]);
    gm.gateway.setBoards([
      { id: A, name: 'La cripta', version: 7, createdAt: '', active: false },
      { id: B, name: 'El bosque', version: 3, createdAt: '', active: false },
    ]);
    open(gm);
    expect(
      await screen.findByText(
        'El grupo no tiene mesa: elige un tablero y pulsa «Llevar al grupo aquí».',
      ),
    ).toBeTruthy();
    cleanup();
    const active = await tableWorld('gm', [cripta, bosque]);
    open(active);
    await screen.findByRole('application');
    expect(screen.queryByText(/El grupo no tiene mesa/)).toBeNull();
  });

  test('a player has no picker: they are shown the active board, whatever they remembered', async () => {
    const world = await tableWorld('player', [cripta, bosque]);
    localStorage.setItem(rememberedBoardKey(world.campaignId), B);
    open(world);
    expect(await screen.findByRole('application', { name: /^Tablero La cripta/ })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Tablero' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'La cripta' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Llevar al grupo aquí' })).toBeNull();
    expect(screen.queryByText('El grupo juega aquí')).toBeNull();
  });

  test('a player is told the table is not ready while no board is active', async () => {
    const world = await tableWorld('player', [cripta]);
    world.gateway.setBoards([
      { id: A, name: 'La cripta', version: 7, createdAt: '', active: false },
    ]);
    open(world);
    expect(await screen.findByText(PLAYER_EMPTY)).toBeTruthy();
    expect(screen.queryByRole('application')).toBeNull();
  });

  test('a player finds the new board on the next refresh when the game master changes it', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const world = await tableWorld('player', [cripta, bosque]);
    open(world);
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    world.gateway.moveGroup(B);
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
    expect(world.gateway.views.at(-1)).toStrictEqual({ boardId: B, viewer: 'party' });
  });
});

describe('the game master follows the group to another board', () => {
  const picker = () => screen.getByRole('combobox', { name: 'Tablero' }) as HTMLSelectElement;

  test('when the group moves from the board they were looking at, the table follows and remembers it', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    world.gateway.moveGroup(B);
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
    expect(picker().value).toBe(B);
    expect(localStorage.getItem(rememberedBoardKey(world.campaignId))).toBe(B);
  });

  test('when they were looking at another board, they stay there', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const torre = { id: 'b0000000-0000-4000-8000-00000000000c', name: 'La torre' };
    const world = await tableWorld('gm', [cripta, bosque, torre]);
    open(world);
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    fireEvent.change(picker(), { target: { value: B } });
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
    world.gateway.moveGroup(torre.id);
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(screen.getByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
    expect(localStorage.getItem(rememberedBoardKey(world.campaignId))).toBe(B);
  });
});

describe('what the table is told as it happens', () => {
  test('a board that moved past the one shown is asked for at once, without the five seconds', async () => {
    const events = createFakeTableEvents();
    const world = await tableWorld('gm', [cripta]);
    open(world, { tableEvents: events });
    await screen.findByRole('application');
    const before = world.gateway.views.length;
    act(() => events.emit(world.campaignId, { kind: 'board', boardId: A, version: 999 }));
    await waitFor(() => expect(world.gateway.views).toHaveLength(before + 1));
  });

  test('a burst of notices is one request', async () => {
    const events = createFakeTableEvents();
    const world = await tableWorld('gm', [cripta]);
    open(world, { tableEvents: events });
    await screen.findByRole('application');
    const before = world.gateway.views.length;
    act(() => {
      for (const version of [998, 999, 1000]) {
        events.emit(world.campaignId, { kind: 'board', boardId: A, version });
      }
    });
    await waitFor(() => expect(world.gateway.views).toHaveLength(before + 1));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(world.gateway.views).toHaveLength(before + 1);
  });

  test('a notice of a version the screen shows already, of another board or of something else asks for nothing', async () => {
    const events = createFakeTableEvents();
    const world = await tableWorld('gm', [cripta]);
    open(world, { tableEvents: events });
    await screen.findByRole('application');
    const before = world.gateway.views.length;
    act(() => {
      events.emit(world.campaignId, { kind: 'board', boardId: A, version: 0 });
      events.emit(world.campaignId, { kind: 'board', boardId: A, version: 1 });
      events.emit(world.campaignId, { kind: 'rolls' });
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(world.gateway.views).toHaveLength(before);
  });

  test('a new board shows up as soon as the table says boards changed', async () => {
    const events = createFakeTableEvents();
    const world = await tableWorld('gm', [cripta, bosque]);
    world.gateway.setBoards([
      { id: A, name: 'La cripta', version: 7, createdAt: '', active: true },
    ]);
    open(world, { tableEvents: events });
    await screen.findByRole('application');
    const lists = world.gateway.lists;
    world.gateway.setBoards([
      { id: A, name: 'La cripta', version: 7, createdAt: '', active: true },
      { id: B, name: 'El bosque', version: 1, createdAt: '', active: false },
    ]);
    act(() => events.emit(world.campaignId, { kind: 'boards' }));
    expect(await screen.findByRole('combobox', { name: 'Tablero' })).toBeTruthy();
    expect(world.gateway.lists).toBeGreaterThan(lists);
  });

  test('a board that is not in the list asks for the list again, one that is does not', async () => {
    const events = createFakeTableEvents();
    const world = await tableWorld('gm', [cripta]);
    open(world, { tableEvents: events });
    await screen.findByRole('application');
    const lists = world.gateway.lists;
    act(() => events.emit(world.campaignId, { kind: 'board', boardId: A, version: 50 }));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(world.gateway.lists).toBe(lists);
    act(() => events.emit(world.campaignId, { kind: 'board', boardId: B, version: 1 }));
    await waitFor(() => expect(world.gateway.lists).toBe(lists + 1));
  });

  test('a table whose list could not be read is asked again when the table says boards changed', async () => {
    const events = createFakeTableEvents();
    const world = await tableWorld('gm', [cripta]);
    world.gateway.failList({ ok: false, error: 'network' });
    open(world, { tableEvents: events });
    expect(await screen.findByText(NETWORK_MESSAGE)).toBeTruthy();
    world.gateway.failList(null);
    act(() => events.emit(world.campaignId, { kind: 'boards' }));
    expect(await screen.findByRole('application')).toBeTruthy();
  });

  test('a board still being opened is asked for again when the table says it moved', async () => {
    const events = createFakeTableEvents();
    const world = await tableWorld('gm', [cripta]);
    const pending = world.gateway.holdViews();
    open(world, { tableEvents: events });
    await waitFor(() => expect(pending).toHaveLength(1));
    act(() => events.emit(world.campaignId, { kind: 'board', boardId: A, version: 1 }));
    await waitFor(() => expect(pending).toHaveLength(2));
  });

  test('the whole view is read again when the connection comes back', async () => {
    const events = createFakeTableEvents();
    const world = await tableWorld('gm', [cripta]);
    open(world, { tableEvents: events });
    await screen.findByRole('application');
    const views = world.gateway.views.length;
    const lists = world.gateway.lists;
    act(() => events.setLink(world.campaignId, 'live'));
    act(() => events.setLink(world.campaignId, 'down'));
    act(() => events.setLink(world.campaignId, 'live'));
    await waitFor(() => expect(world.gateway.views.length).toBeGreaterThan(views));
    expect(world.gateway.lists).toBeGreaterThan(lists);
  });

  test('asks every five seconds while the connection is down, and only now and then while it is live', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const events = createFakeTableEvents();
    const world = await tableWorld('gm', [cripta]);
    open(world, { tableEvents: events });
    await screen.findByRole('application');
    act(() => events.setLink(world.campaignId, 'live'));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1)));
    const live = world.gateway.views.length;
    await act(async () => void (await vi.advanceTimersByTimeAsync(20000)));
    expect(world.gateway.views).toHaveLength(live);
    await act(async () => void (await vi.advanceTimersByTimeAsync(10000)));
    expect(world.gateway.views).toHaveLength(live + 1);
    act(() => events.setLink(world.campaignId, 'down'));
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(world.gateway.views).toHaveLength(live + 2);
  });

  test('the seats are read again when the table says they changed', async () => {
    const events = createFakeTableEvents();
    const world = await tableWorld('gm', [cripta]);
    let asked = 0;
    const seats = {
      ...world.seats,
      list: (campaignId: string) => {
        asked += 1;
        return world.seats.list(campaignId);
      },
    };
    open(world, { tableEvents: events, seats });
    await screen.findByRole('application');
    const before = asked;
    act(() => events.emit(world.campaignId, { kind: 'seats' }));
    await waitFor(() => expect(asked).toBeGreaterThan(before));
  });

  test('the seats the board does not want are not asked for by it, only by the page that does', async () => {
    const events = createFakeTableEvents();
    const world = await tableWorld('player', [cripta]);
    let asked = 0;
    const seats = {
      ...world.seats,
      list: (campaignId: string) => {
        asked += 1;
        return world.seats.list(campaignId);
      },
    };
    open(world, { tableEvents: events, seats });
    await screen.findByRole('application');
    const before = asked;
    act(() => events.emit(world.campaignId, { kind: 'seats' }));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(asked).toBe(before + 1);
  });
});

describe('deleting a board', () => {
  const MENU = 'Este tablero';
  const askToDelete = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Borrar este tablero' }));
    return screen.getByRole('alertdialog');
  };
  const confirm = () => fireEvent.click(screen.getByRole('button', { name: 'Borrar el tablero' }));
  const notice = () => document.querySelector('.table-board-notice') as HTMLElement;

  test('only whoever runs the game is offered it, even with a single board', async () => {
    const gm = await tableWorld('gm', [cripta]);
    open(gm);
    await screen.findByRole('application');
    expect(screen.getByText(MENU).tagName).toBe('SUMMARY');
    expect(screen.getByRole('button', { name: 'Borrar este tablero' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Tablero' })).toBeNull();
    cleanup();
    const player = await tableWorld('player', [cripta]);
    open(player);
    await screen.findByRole('application');
    expect(screen.queryByRole('button', { name: 'Borrar este tablero' })).toBeNull();
    expect(screen.queryByText(MENU)).toBeNull();
  });

  test('with several boards the menu is the one that changes them, and holds the button too', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    expect(screen.getByText('Cambiar de tablero')).toBeTruthy();
    expect(screen.queryByText(MENU)).toBeNull();
    expect(screen.getByRole('button', { name: 'Borrar este tablero' })).toBeTruthy();
  });

  test('asks first, by name, with what is lost and what stays, and the safe answer has the focus', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    fireEvent.change(screen.getByRole('combobox', { name: 'Tablero' }), { target: { value: B } });
    await screen.findByRole('application', { name: /^Tablero El bosque/ });
    const dialog = askToDelete();
    expect(
      within(dialog).getByRole('heading', { name: '¿Borrar el tablero «El bosque»?' }),
    ).toBeTruthy();
    expect(dialog.textContent).toContain(
      'Se perderán sus fichas y su niebla. Se quedan el chat, los personajes y tus mapas. No se puede deshacer.',
    );
    expect(dialog.textContent).not.toContain('combate');
    expect(dialog.textContent).not.toContain('ningún tablero');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Conservarlo' }));
    expect(world.gateway.deletions).toStrictEqual([]);
  });

  test('says the map the board came from stays, when it came from one', async () => {
    const world = await tableWorld('gm', [{ ...cripta, sourceMapId: 'm1' }]);
    open(world);
    await screen.findByRole('application');
    expect(askToDelete().textContent).toContain('el mapa del que salió');
  });

  test('keeping it, with the button or with Escape, deletes nothing', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    askToDelete();
    fireEvent.click(screen.getByRole('button', { name: 'Conservarlo' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    askToDelete();
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(world.gateway.deletions).toStrictEqual([]);
  });

  test('the board the group plays on says they will see none, and the fight going on is lost with it', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    const combat = createFakeCombat(combatView([entry()]));
    combat.views.set('gm', combatView([entry()]));
    open(world, { combat });
    await screen.findByRole('application');
    await waitFor(() => expect(combat.calls.length).toBeGreaterThan(0));
    const dialog = askToDelete();
    await waitFor(() =>
      expect(dialog.textContent).toContain(
        'Se perderán sus fichas y su niebla y el combate en curso.',
      ),
    );
    expect(dialog.textContent).toContain('El grupo no verá ningún tablero hasta que elijas otro.');
  });

  test('a combat does not count against a board the group does not play on', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    const combat = createFakeCombat(combatView([entry()]));
    combat.views.set('gm', combatView([entry()]));
    open(world, { combat });
    await screen.findByRole('application');
    await waitFor(() => expect(combat.calls.length).toBeGreaterThan(0));
    fireEvent.change(screen.getByRole('combobox', { name: 'Tablero' }), { target: { value: B } });
    await screen.findByRole('application', { name: /^Tablero El bosque/ });
    expect(askToDelete().textContent).not.toContain('combate');
  });

  test('deleting one that is not the active one leaves the group where it was, and the notice says so', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    fireEvent.change(screen.getByRole('combobox', { name: 'Tablero' }), { target: { value: B } });
    await screen.findByRole('application', { name: /^Tablero El bosque/ });
    (document.querySelector('.table-board-menu') as HTMLDetailsElement).open = true;
    askToDelete();
    confirm();
    await waitFor(() => expect(notice().textContent).toBe('Has borrado el tablero «El bosque».'));
    expect(world.gateway.deletions).toStrictEqual([B]);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await screen.findByRole('application', { name: /^Tablero La cripta/ })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Tablero' })).toBeNull();
    expect(screen.queryByText(/El grupo no tiene mesa/)).toBeNull();
    expect(document.activeElement).toBe(notice());
    expect((document.querySelector('.table-board-menu') as HTMLDetailsElement).open).toBe(false);
  });

  test('deleting the active one with others left tells the master the group has no board to be on', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    askToDelete();
    confirm();
    await waitFor(() =>
      expect(notice().textContent).toBe(
        'Has borrado el tablero «La cripta». El grupo no verá ningún tablero hasta que elijas otro.',
      ),
    );
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
    expect(
      screen.getByText('El grupo no tiene mesa: elige un tablero y pulsa «Llevar al grupo aquí».'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Llevar al grupo aquí' })).toBeTruthy();
    expect(document.activeElement).toBe(notice());
  });

  test('deleting the last board leaves the way to the library, with the keyboard on the notice', async () => {
    const world = await tableWorld('gm', [cripta]);
    open(world);
    await screen.findByRole('application');
    askToDelete();
    confirm();
    expect(await screen.findByRole('link', { name: GM_EMPTY_LEAD })).toBeTruthy();
    expect(notice().textContent).toMatch(/^Has borrado el tablero «La cripta»\./);
    await waitFor(() => expect(document.activeElement).toBe(notice()));
    expect(screen.queryByRole('application')).toBeNull();
  });

  test('it is the same in the test table, which then offers to start again', async () => {
    const world = await tableWorld('gm', [cripta]);
    renderApp('/bedian/mesa', { auth: world.auth, board: world.gateway });
    await screen.findByRole('application');
    askToDelete();
    confirm();
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Empieza la partida' }),
    ).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(notice()));
    expect(notice().textContent).toMatch(/^Has borrado el tablero «La cripta»\./);
  });

  test('a refusal is told in the dialog, which stays to try again', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    world.gateway.failDelete({ ok: false, error: 'network' });
    open(world);
    await screen.findByRole('application');
    askToDelete();
    confirm();
    expect(await within(screen.getByRole('alertdialog')).findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alertdialog').textContent).toContain(NETWORK_MESSAGE);
    expect(notice().textContent).toBe('');
    world.gateway.failDelete(null);
    confirm();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(world.gateway.deletions).toStrictEqual([A, A]);
  });

  test('a board that was deleted from another tab meanwhile is told as gone, with no crash', async () => {
    const world = await tableWorld('gm', [cripta, bosque]);
    open(world);
    await screen.findByRole('application');
    askToDelete();
    world.gateway.dropBoard(A);
    confirm();
    expect(await within(screen.getByRole('alertdialog')).findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alertdialog').textContent).toContain(
      'Este tablero se ha esfumado, o no es de tu mesa: no lo encontramos.',
    );
  });

  test('a second tab of the master, and the players, find the board gone when the table says boards changed', async () => {
    const events = createFakeTableEvents();
    const gm = await tableWorld('gm', [cripta, bosque]);
    open(gm, { tableEvents: events });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    gm.gateway.dropBoard(A);
    act(() => events.emit(gm.campaignId, { kind: 'boards' }));
    expect(await screen.findByRole('application', { name: /^Tablero El bosque/ })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Tablero' })).toBeNull();
    cleanup();
    const player = await tableWorld('player', [cripta]);
    open(player, { tableEvents: events });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    player.gateway.dropBoard(A);
    act(() => events.emit(player.campaignId, { kind: 'boards' }));
    expect(await screen.findByText(PLAYER_EMPTY)).toBeTruthy();
    expect(screen.queryByRole('application')).toBeNull();
    expect(screen.queryAllByRole('alert').filter((alert) => alert.textContent)).toHaveLength(0);
  });
});

import { cleanup, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { boardFailureMessage } from '../../../src/application/board/boardMessages';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import { openMap, withTerrain } from '../../domain/board/moveFixtures';
import { boardToken } from '../../server/board/boardFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const GUARD = 'a0000000-0000-4000-8000-0000000000c1';
const NEIGHBOUR = 'a0000000-0000-4000-8000-0000000000c2';

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => recordingContext() as never,
  );
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const fit = fitView({ width: 8, height: 8 }, { width: 800, height: 600 }, NO_INSET);
const cell = (x: number, y: number) => ({
  clientX: fit.x + (x + 0.5) * fit.cellPx,
  clientY: fit.y + (y + 0.5) * fit.cellPx,
});
const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };
const finger = { pointerType: 'touch', button: 0, pointerId: 1 };
const canvas = () => screen.getByRole('application');
const status = () => document.querySelector('.table-board-status')?.textContent;
const stageBox = () => document.querySelector('.table-board-stage') as HTMLElement;
const fake = (world: TableWorld) =>
  world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>;
const bar = () => document.querySelector('.table-route-bar');
const dots = () =>
  [...document.querySelectorAll('.piece-route-point text')].map((n) => n.textContent);
const key = (name: string) => fireEvent.keyDown(canvas(), { key: name });
const tap = (x: number, y: number, kind = mouse) => {
  fireEvent.pointerDown(canvas(), { ...kind, ...cell(x, y) });
  fireEvent.pointerUp(canvas(), { ...kind, ...cell(x, y) });
};
const pick = (name: string) =>
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name }));
const button = (name: string) => screen.getByRole('button', { name });

async function table(role: 'gm' | 'player' = 'gm') {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  fake(world).store.board.tokens.push(
    boardToken({
      id: GUARD,
      side: 'ambient',
      ownerId: null,
      x: 2,
      y: 2,
      label: 'Guardia',
      ambientScript: 'guardia-de-ronda',
      visibleToParty: true,
    }),
    boardToken({
      id: NEIGHBOUR,
      side: 'ambient',
      ownerId: null,
      x: 6,
      y: 6,
      label: 'Vecina',
      ambientScript: 'vecina',
      visibleToParty: true,
    }),
  );
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
  });
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return world;
}

const rightClick = (x: number, y: number) =>
  fireEvent(stageBox(), createEvent.contextMenu(stageBox(), cell(x, y)));
const entries = (name: string) =>
  within(screen.getByRole('menu', { name }))
    .getAllByRole('menuitem')
    .map((item) => item.textContent);

/** The library of the script arrives after the board, so the menu is opened again until it has the entry. */
async function openGuardMenu() {
  for (let attempt = 0; attempt < 50; attempt++) {
    rightClick(2, 2);
    if (entries('Ficha de Guardia').includes('Marcar ruta')) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('the menu of the guard never had the entry of the route');
}

async function begin(world?: TableWorld) {
  const ready = world ?? (await table());
  await openGuardMenu();
  pick('Marcar ruta');
  await waitFor(() => expect(bar()).toBeTruthy());
  return ready;
}

describe('the menu of a token that patrols', () => {
  test('has the entry right after the one that renames', async () => {
    await table();
    await openGuardMenu();
    const names = entries('Ficha de Guardia');
    expect(names.indexOf('Marcar ruta')).toBe(names.indexOf('Renombrar') + 1);
  });

  test('a token whose script does not patrol has none', async () => {
    await table();
    await openGuardMenu();
    rightClick(6, 6);
    await screen.findByRole('menu', { name: 'Ficha de Vecina' });
    expect(entries('Ficha de Vecina')).not.toContain('Marcar ruta');
  });

  test('a player never has it', async () => {
    await table('player');
    rightClick(2, 2);
    const menu = await screen.findByRole('menu');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(within(menu).queryByRole('menuitem', { name: 'Marcar ruta' })).toBeNull();
  });
});

describe('marking a route with the mouse', () => {
  test('starts by saying how, and shows the bar with no points', async () => {
    await begin();
    expect(status()).toContain('Marcando la ruta de «Guardia»');
    expect(screen.getByText('0 de 20 puntos')).toBeTruthy();
    expect(dots()).toStrictEqual([]);
    expect(document.querySelector('.piece-route-cursor')).toBeTruthy();
  });

  test('each tap adds a point, drawn in order, and joined by a line from the second', async () => {
    await begin();
    tap(2, 2);
    expect(dots()).toStrictEqual(['1']);
    expect(document.querySelector('.piece-route-line')).toBeNull();
    tap(6, 2);
    tap(6, 5);
    expect(dots()).toStrictEqual(['1', '2', '3']);
    expect(document.querySelector('.piece-route-line')).toBeTruthy();
    expect(status()).toBe('Punto 3: columna 7, fila 6. La ruta tiene 3 puntos.');
    expect(screen.getByText('3 de 20 puntos')).toBeTruthy();
  });

  test('a tap on the last point again is not another point', async () => {
    await begin();
    tap(2, 2);
    tap(2, 2);
    expect(dots()).toStrictEqual(['1']);
    expect(status()).toBe('Ese punto ya es el último de la ruta.');
  });

  test('a tap off the map adds no point', async () => {
    await begin();
    tap(-1, 2);
    expect(dots()).toStrictEqual([]);
  });

  test('a token under a tap is not moved nor chosen while marking', async () => {
    const world = await begin();
    const before = fake(world).store.board.version;
    tap(2, 2);
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(2, 2) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(5, 5) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(5, 5) });
    expect(fake(world).store.board.version).toBe(before);
    expect(fake(world).store.board.tokens.find((token) => token.id === GUARD)).toMatchObject({
      x: 2,
      y: 2,
    });
  });

  test('the twenty-first point is refused, and says so', async () => {
    await begin();
    for (let index = 0; index < 20; index++) tap(index % 2, 0);
    expect(dots()).toHaveLength(20);
    tap(5, 5);
    expect(dots()).toHaveLength(20);
    expect(status()).toContain('20 puntos');
  });

  test('the last point is taken away, and so are all of them', async () => {
    await begin();
    tap(1, 1);
    tap(3, 3);
    fireEvent.click(button('Quitar el último'));
    expect(dots()).toStrictEqual(['1']);
    expect(status()).toBe('Quitado el último punto. La ruta tiene 1 punto.');
    fireEvent.click(button('Borrar la ruta'));
    expect(dots()).toStrictEqual([]);
    expect(status()).toContain('Ruta vacía');
    fireEvent.click(button('Quitar el último'));
    expect(status()).toBe('No hay ningún punto que quitar.');
  });

  test('Listo keeps the route on the server and closes the bar', async () => {
    const world = await begin();
    tap(1, 1);
    tap(5, 1);
    fireEvent.click(button('Listo'));
    await waitFor(() => expect(status()).toContain('Ruta guardada'));
    expect(bar()).toBeNull();
    expect(fake(world).routes.get(GUARD)).toStrictEqual([
      { x: 1, y: 1 },
      { x: 5, y: 1 },
    ]);
    expect(document.querySelector('.piece-route')).toBeNull();
  });

  test('Cancelar leaves the route as it was', async () => {
    const world = await begin();
    tap(1, 1);
    fireEvent.click(button('Cancelar'));
    expect(bar()).toBeNull();
    expect(status()).toBe('Ruta sin cambios.');
    expect(fake(world).routes.size).toBe(0);
  });

  test('marking again starts from the route that was kept, and an empty one takes it away', async () => {
    const world = await begin();
    tap(1, 1);
    tap(5, 1);
    fireEvent.click(button('Listo'));
    await waitFor(() => expect(bar()).toBeNull());
    await openGuardMenu();
    pick('Marcar ruta');
    await waitFor(() => expect(dots()).toStrictEqual(['1', '2']));
    fireEvent.click(button('Borrar la ruta'));
    fireEvent.click(button('Listo'));
    await waitFor(() => expect(status()).toContain('Ruta borrada'));
    expect(fake(world).routes.size).toBe(0);
  });

  test('a token that is no longer there ends the marking, with the reason', async () => {
    const world = await begin();
    tap(1, 1);
    fake(world).store.board.tokens = fake(world).store.board.tokens.filter(
      (token) => token.id !== GUARD,
    );
    fireEvent.click(button('Listo'));
    await waitFor(() =>
      expect(status()).toBe(boardFailureMessage({ ok: false, error: 'token_not_found' })),
    );
    expect(bar()).toBeNull();
    expect(fake(world).routes.size).toBe(0);
  });

  test('a point where it cannot stand is refused, and the bar stays to put it right', async () => {
    const world = await begin();
    fake(world).store.board.map = withTerrain(
      fake(world).store.board.map,
      { x: 3, y: 3 },
      'impassable',
    );
    tap(3, 3);
    fireEvent.click(button('Listo'));
    await waitFor(() =>
      expect(status()).toBe(boardFailureMessage({ ok: false, error: 'cell_blocked' })),
    );
    expect(bar()).toBeTruthy();
    fireEvent.click(button('Quitar el último'));
    tap(4, 4);
    fireEvent.click(button('Listo'));
    await waitFor(() => expect(bar()).toBeNull());
    expect(fake(world).routes.get(GUARD)).toStrictEqual([{ x: 4, y: 4 }]);
  });

  test('a route that cannot says why, and marking does not begin', async () => {
    const world = await table();
    await openGuardMenu();
    fake(world).store.board.tokens = fake(world).store.board.tokens.filter(
      (token) => token.id !== GUARD,
    );
    pick('Marcar ruta');
    await waitFor(() =>
      expect(status()).toBe(boardFailureMessage({ ok: false, error: 'token_not_found' })),
    );
    expect(bar()).toBeNull();
  });
});

describe('marking a route with a finger', () => {
  test('a touch adds a point as a click does', async () => {
    await begin();
    tap(3, 4, finger);
    tap(5, 4, finger);
    expect(dots()).toStrictEqual(['1', '2']);
  });

  test('the bar is a group of buttons by name', async () => {
    await begin();
    const group = screen.getByRole('group', { name: 'Ruta de «Guardia»' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((item) => item.textContent),
    ).toStrictEqual(['Listo', 'Quitar el último', 'Borrar la ruta', 'Cancelar']);
  });
});

describe('marking a route with the keyboard', () => {
  test('arrows move the cursor from the last point, Space marks and Enter keeps it', async () => {
    const world = await begin();
    key('ArrowRight');
    expect(status()).toMatch(/^Columna \d+, fila \d+\.$/);
    key(' ');
    key('ArrowDown');
    key('ArrowDown');
    key(' ');
    expect(dots()).toStrictEqual(['1', '2']);
    key('Backspace');
    expect(dots()).toStrictEqual(['1']);
    key('Enter');
    await waitFor(() => expect(status()).toContain('Ruta guardada'));
    expect(fake(world).routes.get(GUARD)).toStrictEqual([{ x: 3, y: 2 }]);
  });

  test('the cursor stays on the map', async () => {
    await begin();
    for (let step = 0; step < 12; step++) key('ArrowLeft');
    for (let step = 0; step < 12; step++) key('ArrowUp');
    key(' ');
    expect(status()).toBe('Punto 1: columna 1, fila 1. La ruta tiene 1 punto.');
  });

  test('Escape leaves, and any other key is not taken', async () => {
    await begin();
    key('q');
    expect(bar()).toBeTruthy();
    key('Escape');
    expect(bar()).toBeNull();
    expect(status()).toBe('Ruta sin cambios.');
  });

  test('a key with a modifier is not the marking', async () => {
    await begin();
    fireEvent.keyDown(canvas(), { key: ' ', ctrlKey: true });
    fireEvent.keyDown(canvas(), { key: ' ', altKey: true });
    fireEvent.keyDown(canvas(), { key: ' ', metaKey: true });
    expect(dots()).toStrictEqual([]);
  });
});

describe('who sees a route', () => {
  test('a player is shown nothing of it, drawn or sent', async () => {
    const world = await begin();
    tap(1, 1);
    fireEvent.click(button('Listo'));
    await waitFor(() => expect(fake(world).routes.size).toBe(1));
    cleanup();
    await table('player');
    expect(document.querySelector('.piece-route')).toBeNull();
    expect(bar()).toBeNull();
  });
});

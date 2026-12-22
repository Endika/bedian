import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import { openMap } from '../../domain/board/moveFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const BEN = 'e0000000-0000-4000-8000-0000000000b1';
const ORC = 'a0000000-0000-4000-8000-0000000000f1';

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
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const fit = fitView({ width: 8, height: 8 }, { width: 800, height: 600 }, NO_INSET);
const cell = (x: number, y: number) => ({
  clientX: fit.x + (x + 0.5) * fit.cellPx,
  clientY: fit.y + (y + 0.5) * fit.cellPx,
});
const finger = { pointerType: 'touch', button: 0, pointerId: 1 };
const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };
const canvas = () => screen.getByRole('application');
const status = () => document.querySelector('.table-board-status')?.textContent;
const store = (world: TableWorld) =>
  (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const token = (world: TableWorld, id: string) =>
  store(world).board.tokens.find((candidate) => candidate.id === id);
const menu = () => screen.queryByRole('menu');
const items = () => within(screen.getByRole('menu')).getAllByRole('menuitem');
const pick = (name: string) =>
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name }));
const place = () => screen.getByRole('button', { name: 'Colocar a Bran' });

async function table(role: 'gm' | 'player' = 'gm') {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  if (role === 'gm') await world.seat(BEN, 'Bran', 'Ben');
  store(world).setRole(BEN, 'player');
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

const selectOrc = () => {
  fireEvent.keyDown(canvas(), { key: 'Enter' });
  fireEvent.keyDown(canvas(), { key: 'Enter' });
};

describe('placing with a finger', () => {
  async function start() {
    const world = await table();
    await waitFor(() => expect(place()).toBeTruthy());
    fireEvent.click(place());
    return world;
  }

  test('floats a bar with the two ways out, large enough to touch', async () => {
    await start();
    const bar = screen.getByRole('group', { name: 'Colocar la ficha «Bran»' });
    expect(
      within(bar)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toStrictEqual(['Colocar aquí', 'Cancelar']);
  });

  test('has no bar when nothing is being placed', async () => {
    await table();
    expect(screen.queryByRole('group', { name: /Colocar la ficha/ })).toBeNull();
  });

  test('a tap picks the cell, says where, and the bar places the piece there', async () => {
    const world = await start();
    fireEvent.pointerDown(canvas(), { ...finger, ...cell(5, 2) });
    fireEvent.pointerUp(canvas(), { ...finger, ...cell(5, 2) });
    expect(status()).toBe('Columna 6, fila 3.');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Colocar aquí' }));
    });
    await waitFor(() =>
      expect(store(world).board.tokens.find((t) => t.label === 'Bran')).toMatchObject({
        x: 5,
        y: 2,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: /Colocar la ficha/ })).toBeNull(),
    );
  });

  test('Cancel leaves it', async () => {
    const world = await start();
    const before = store(world).board.tokens.length;
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(status()).toBe('Has dejado de colocar la ficha.');
    expect(screen.queryByRole('group', { name: /Colocar la ficha/ })).toBeNull();
    expect(store(world).board.tokens).toHaveLength(before);
  });

  test('each arrow says the column and the row', async () => {
    await start();
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    expect(status()).toMatch(/^Columna \d+, fila \d+\.$/);
    const first = status();
    fireEvent.keyDown(canvas(), { key: 'ArrowDown' });
    expect(status()).not.toBe(first);
  });
});

describe('one action at a time', () => {
  test('a second press on Place while the first is under way sends nothing more', async () => {
    const world = await table();
    await waitFor(() => expect(place()).toBeTruthy());
    const real = world.gateway.place;
    let answer: () => void = () => {};
    const places = vi.fn((request: Parameters<typeof real>[0]) => {
      return new Promise<Awaited<ReturnType<typeof real>>>((resolve) => {
        answer = () => resolve(real(request));
      });
    });
    world.gateway.place = places;
    fireEvent.click(place());
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    fireEvent.click(screen.getByRole('button', { name: 'Colocar aquí' }));
    fireEvent.click(screen.getByRole('button', { name: 'Colocar aquí' }));
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    expect(places).toHaveBeenCalledTimes(1);
    await act(async () => answer());
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: /Colocar la ficha/ })).toBeNull(),
    );
  });

  test('the menu does nothing meanwhile either', async () => {
    const world = await table();
    selectOrc();
    fireEvent.keyDown(canvas(), { key: 'm' });
    const real = world.gateway.patch;
    let answer: () => void = () => {};
    const patches = vi.fn((request: Parameters<typeof real>[0]) => {
      return new Promise<Awaited<ReturnType<typeof real>>>((resolve) => {
        answer = () => resolve(real(request));
      });
    });
    world.gateway.patch = patches;
    pick('Ocultar a los jugadores');
    fireEvent.keyDown(canvas(), { key: 'm' });
    pick('Quitar');
    expect(patches).toHaveBeenCalledTimes(1);
    await act(async () => answer());
    await waitFor(() => expect(token(world, ORC)?.hidden).toBe(true));
  });

  test('undo is not sent while another action is under way', async () => {
    const world = await table();
    selectOrc();
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    await waitFor(() => expect(token(world, ORC)?.x).toBe(5));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /Deshacer/ }).getAttribute('aria-disabled'),
      ).toBeNull(),
    );
    const real = world.gateway.move;
    const moves = vi.fn(real);
    world.gateway.move = moves;
    const before = moves.mock.calls.length;
    const patch = world.gateway.patch;
    let answer: () => void = () => {};
    world.gateway.patch = (request) =>
      new Promise((resolve) => {
        answer = () => resolve(patch(request));
      });
    fireEvent.keyDown(canvas(), { key: 'm' });
    pick('Ocultar a los jugadores');
    fireEvent.click(screen.getByRole('button', { name: /Deshacer/ }));
    expect(moves.mock.calls).toHaveLength(before);
    await act(async () => answer());
  });
});

describe('what a change does to the last move', () => {
  test('any other change by the master takes the undo away', async () => {
    const world = await table();
    selectOrc();
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    await waitFor(() => expect(token(world, ORC)?.x).toBe(5));
    const undo = () => screen.getByRole('button', { name: /Deshacer/ });
    await waitFor(() => expect(undo().getAttribute('aria-disabled')).toBeNull());
    fireEvent.keyDown(canvas(), { key: 'm' });
    pick('Ocultar a los jugadores');
    await waitFor(() => expect(token(world, ORC)?.hidden).toBe(true));
    await waitFor(() => expect(undo().getAttribute('aria-disabled')).toBe('true'));
  });
});

describe('holding a token with the mouse', () => {
  test('does not open the menu, only a finger or a pen does', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await table();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(4, 4) });
    act(() => void vi.advanceTimersByTime(600));
    expect(menu()).toBeNull();
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(4, 4) });
    fireEvent.pointerDown(canvas(), { ...finger, pointerType: 'pen', ...cell(4, 4) });
    act(() => void vi.advanceTimersByTime(600));
    expect(menu()).not.toBeNull();
  });
});

describe('the menu with the keyboard', () => {
  async function open() {
    const world = await table();
    selectOrc();
    fireEvent.keyDown(canvas(), { key: 'm' });
    return world;
  }

  test('puts the focus on the first entry as it opens, and only that one is in the tab order', async () => {
    await open();
    expect(document.activeElement).toBe(items()[0]);
    expect(items().map((item) => item.tabIndex)).toStrictEqual(
      items().map((_, i) => (i === 0 ? 0 : -1)),
    );
  });

  test('the arrows move the focus and the tab stop with it, going round', async () => {
    await open();
    const entries = items();
    fireEvent.keyDown(entries[0] as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(entries[1]);
    expect(items().map((item) => item.tabIndex)).toStrictEqual(
      items().map((_, i) => (i === 1 ? 0 : -1)),
    );
    fireEvent.keyDown(entries[1] as HTMLElement, { key: 'ArrowUp' });
    fireEvent.keyDown(entries[0] as HTMLElement, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(entries.at(-1));
    fireEvent.keyDown(entries.at(-1) as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(entries[0]);
    fireEvent.keyDown(entries[0] as HTMLElement, { key: 'End' });
    expect(document.activeElement).toBe(entries.at(-1));
    fireEvent.keyDown(entries.at(-1) as HTMLElement, { key: 'Home' });
    expect(document.activeElement).toBe(entries[0]);
  });

  test('Tab closes it and gives the focus back to the map', async () => {
    await open();
    fireEvent.keyDown(items()[0] as HTMLElement, { key: 'Tab' });
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(canvas());
  });

  test('Shift and Tab do the same', async () => {
    await open();
    fireEvent.keyDown(items()[0] as HTMLElement, { key: 'Tab', shiftKey: true });
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(canvas());
  });

  test.each([
    [['Renombrar']],
    [['Dar PG']],
    [['Barras', 'Añadir la barra 1']],
    [['Condiciones']],
    [['Color del borde']],
  ])('Tab goes on to the next field in the form of %s', async (path) => {
    await open();
    for (const entry of path) pick(entry);
    const field = document.querySelector('.token-menu form input') as HTMLElement;
    expect(fireEvent.keyDown(field, { key: 'Tab' })).toBe(true);
    expect(field.isConnected).toBe(true);
  });

  test('Escape is heard wherever the focus is, and twice from a step closes it with the focus on the map', async () => {
    await open();
    pick('Cambiar bando');
    expect(items().map((item) => item.textContent)).toContain('Neutral');
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(items().map((item) => item.textContent)).toContain('Cambiar bando');
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(canvas());
  });

  test('other keys on the document leave it open', async () => {
    await open();
    fireEvent.keyDown(document, { key: 'a' });
    expect(menu()).not.toBeNull();
  });

  test('a press outside closes it and gives the focus to the map', async () => {
    await open();
    fireEvent.pointerDown(document.body);
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(canvas());
  });

  test('a press inside it does not close it', async () => {
    await open();
    fireEvent.pointerDown(items()[0] as HTMLElement);
    expect(menu()).not.toBeNull();
  });

  test('opens left of the token when it does not fit on the right', async () => {
    await table();
    fireEvent.pointerDown(canvas(), { ...finger, ...cell(1, 1) });
    fireEvent.pointerUp(canvas(), { ...finger, ...cell(1, 1) });
    fireEvent.keyDown(canvas(), { key: 'm' });
    const box = document.querySelector('.token-menu') as HTMLElement;
    expect(box.style.width).toBe('224px');
    expect(Number.parseFloat(box.style.left)).toBeGreaterThanOrEqual(8);
  });
});

describe('renaming', () => {
  test('comes out with the name selected and a visible Cancel that goes back', async () => {
    await table();
    selectOrc();
    fireEvent.keyDown(canvas(), { key: 'm' });
    pick('Renombrar');
    const field = screen.getByLabelText('Nombre nuevo') as HTMLInputElement;
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd]).toStrictEqual([0, field.value.length]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(items().map((item) => item.textContent)).toContain('Renombrar');
  });
});

describe('a name typed while something else is under way', () => {
  test.each([
    ['a new name', ['Renombrar'], 'Nombre nuevo', 'patch'],
    ['a disguise', ['Disfrazar', 'Que parezca neutral'], 'Nombre que verá el grupo', 'disguise'],
  ] as const)('%s is not sent, and stays there', async (_, steps, label, call) => {
    const world = await table();
    selectOrc();
    fireEvent.keyDown(canvas(), { key: 'm' });
    for (const step of steps) pick(step);
    const real = world.gateway.place;
    let answer: () => void = () => {};
    world.gateway.place = (request) =>
      new Promise((resolve) => {
        answer = () => resolve(real(request));
      });
    const sent = vi.spyOn(world.gateway, call);
    fireEvent.click(screen.getByRole('button', { name: 'Colocar a Bran' }));
    fireEvent.click(screen.getByRole('button', { name: 'Colocar aquí' }));
    fireEvent.input(screen.getByLabelText(label), { target: { value: 'Otro' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(sent).not.toHaveBeenCalled();
    expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe('Otro');
    await act(async () => answer());
  });
});

describe('leaving the party', () => {
  test('warns in the menu, and changes only when confirmed', async () => {
    const world = await table();
    await waitFor(() => expect(place()).toBeTruthy());
    fireEvent.click(place());
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    await act(async () => {
      fireEvent.keyDown(canvas(), { key: 'Enter' });
    });
    await waitFor(() =>
      expect(store(world).board.tokens.some((t) => t.label === 'Bran')).toBe(true),
    );
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: /Colocar la ficha/ })).toBeNull(),
    );
    const bran = store(world).board.tokens.find((t) => t.label === 'Bran');
    const stage = document.querySelector('.table-board-stage') as HTMLElement;
    fireEvent.contextMenu(stage, cell(bran?.x ?? 0, bran?.y ?? 0));
    expect(bran?.ownerId).toBe(BEN);
    pick('Cambiar bando');
    pick('Hostil');
    expect(
      screen.getByText('Bran deja de ser del grupo y su plaza se queda sin ficha.'),
    ).toBeTruthy();
    expect(items().map((item) => item.textContent)).toStrictEqual(['Cambiar', 'Cancelar']);
    pick('Cancelar');
    expect(items().map((item) => item.textContent)).toContain('Cambiar bando');
    pick('Cambiar bando');
    pick('Hostil');
    pick('Cambiar');
    await waitFor(() =>
      expect(store(world).board.tokens.find((t) => t.label === 'Bran')).toMatchObject({
        side: 'foe',
        ownerId: null,
      }),
    );
    await waitFor(() => expect(status()).toBe('La ficha «Bran» cambia de bando: ahora es hostil.'));
  });
});

describe('what is said', () => {
  test('goes from the screen after five seconds, and stays for the screen reader as it was', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await table();
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    expect(status()).not.toBe('');
    act(() => void vi.advanceTimersByTime(4999));
    expect(status()).not.toBe('');
    act(() => void vi.advanceTimersByTime(1));
    expect(status()).toBe('');
    expect(document.querySelector('.table-board-status')?.getAttribute('role')).toBe('status');
  });
});

describe('looking from another place', () => {
  const lookFrom = (value: string) =>
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), { target: { value } });

  test('waits for the view it asked for, with the map dimmed and busy', async () => {
    const world = await table();
    await waitFor(() => expect(screen.getByRole('option', { name: 'Bran (Ben)' })).toBeTruthy());
    const stage = document.querySelector('.table-board-stage') as HTMLElement;
    expect(stage.getAttribute('aria-busy')).toBeNull();
    const held = world.gateway.holdViews();
    lookFrom(BEN);
    await waitFor(() => expect(held.length).toBeGreaterThan(0));
    expect(stage.getAttribute('aria-busy')).toBe('true');
    const last = held.at(-1);
    await act(async () => {
      const answer = await (
        world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>
      )
        .as(USER)
        .viewAs(last?.request as never);
      last?.settle(answer);
    });
    await waitFor(() => expect(stage.getAttribute('aria-busy')).toBeNull());
  });

  test('the master again when the person chosen is no longer at the table', async () => {
    const world = await table();
    await waitFor(() => expect(screen.getByRole('option', { name: 'Bran (Ben)' })).toBeTruthy());
    lookFrom(BEN);
    await waitFor(() => expect(world.gateway.views.at(-1)?.viewer).toBe(BEN));
    const seated = await world.seats.list(world.campaignId);
    if (!seated.ok) throw new Error(seated.error);
    await world.seats.removeSeat(seated.value[0]?.id as string);
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() =>
      expect((screen.getByRole('combobox', { name: 'Ver como' }) as HTMLSelectElement).value).toBe(
        'gm',
      ),
    );
  });

  test('the seats are asked for again while the page is on screen', async () => {
    const world = await table();
    await waitFor(() => expect(screen.getByRole('option', { name: 'Bran (Ben)' })).toBeTruthy());
    await world.seat('e0000000-0000-4000-8000-0000000000b2', 'Cai', 'Cai');
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(screen.getByRole('option', { name: 'Cai (Cai)' })).toBeTruthy());
  });
});

const helpText = () => document.querySelector('[id^="board-help-"]')?.textContent ?? '';

describe('seats that cannot be read', () => {
  test('leave the table with the master and the party to look from', async () => {
    const world = await tableWorld('gm', [
      { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
    ]);
    const failing = { ...world.seats, list: async () => ({ ok: false, error: 'network' }) };
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: failing as never,
    });
    await screen.findByRole('application');
    const options = within(screen.getByRole('combobox', { name: 'Ver como' })).getAllByRole(
      'option',
    );
    expect(options.map((option) => option.textContent)).toStrictEqual(['Máster', 'El grupo']);
  });
});

describe('the keyboard help', () => {
  test('calls Enter "Intro" in both helps', async () => {
    await table();
    expect(helpText()).toContain('Intro elige una ficha');
    expect(helpText()).not.toContain('Enter');
  });

  test('is the player one for a player', async () => {
    await table('player');
    expect(helpText()).toContain('Intro elige tu ficha');
    expect(helpText()).not.toContain('Enter');
  });
});

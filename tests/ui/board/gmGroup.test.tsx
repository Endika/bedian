import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import { clipboardKey } from '../../../src/application/board/table/clipboard';
import { openMap } from '../../domain/board/moveFixtures';
import { boardToken } from '../../server/board/boardFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { openMapTools } from './mapTools';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const B = 'b0000000-0000-4000-8000-00000000000b';
const ANA = 'a0000000-0000-4000-8000-0000000000a1';
const BEN = 'e0000000-0000-4000-8000-0000000000b1';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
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
const canvas = () => screen.getByRole('application');
const status = () => document.querySelector('.table-board-status')?.textContent;
const key = (name: string, extra: KeyboardEventInit = {}) =>
  fireEvent.keyDown(canvas(), { key: name, ...extra });
const store = (world: TableWorld, id = A) =>
  (world.fakes.get(id) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const chosen = () => document.querySelectorAll('.piece-chosen').length;
const landing = () => document.querySelectorAll('.piece-pasting').length;
const tool = (name: RegExp | string) => screen.getByRole('button', { name });

async function table(
  role: 'gm' | 'player' = 'gm',
  boards: { id: string; name: string }[] = [{ id: A, name: 'La cripta' }],
) {
  const world = await tableWorld(
    role,
    boards.map((spec) => ({ ...spec, map: { ...openMap(8, 8), fog: false } })),
  );
  ownedByBen(world);
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
  });
  await screen.findByRole('application');
  openMapTools();
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return world;
}

/** The token of the party is Ben's, who sits at the table: a person the server knows as an owner. */
function ownedByBen(world: TableWorld) {
  for (const fake of world.fakes.values()) {
    fake.store.setRole(BEN, 'player');
    for (const token of fake.store.board.tokens) {
      if (token.side === 'party') token.ownerId = BEN;
    }
  }
}

/** Shift and a click on the cell, as the mouse makes it. */
function shiftClick(x: number, y: number) {
  fireEvent.pointerDown(canvas(), { ...mouse, shiftKey: true, ...cell(x, y) });
  fireEvent.pointerUp(canvas(), { ...mouse, shiftKey: true, ...cell(x, y) });
}

/** The two tokens of the board, chosen. */
function chooseBoth() {
  shiftClick(1, 1);
  shiftClick(4, 4);
}

describe('choosing tokens', () => {
  test('Shift and a click chooses a token, and again lets it go', async () => {
    const world = await table();
    shiftClick(1, 1);
    expect(chosen()).toBe(1);
    expect(status()).toBe('Elegida 1 ficha.');
    shiftClick(4, 4);
    expect(chosen()).toBe(2);
    expect(status()).toBe('Elegidas 2 fichas.');
    shiftClick(1, 1);
    expect(chosen()).toBe(1);
    expect(status()).toBe('Elegida 1 ficha.');
    expect(store(world).board.tokens.find((token) => token.id === ANA)).toMatchObject({
      x: 1,
      y: 1,
    });
  });

  test('the chosen token is boxed over its cell', async () => {
    await table();
    shiftClick(1, 1);
    const box = document.querySelector('.piece-chosen');
    expect(box?.getAttribute('x')).toBe(String(fit.x + fit.cellPx));
    expect(box?.getAttribute('y')).toBe(String(fit.y + fit.cellPx));
  });

  test('Shift and a click on bare ground chooses nothing', async () => {
    await table();
    shiftClick(6, 1);
    expect(chosen()).toBe(0);
  });

  test('Shift and a drag draws a box and chooses the tokens it covers, adding to those already chosen', async () => {
    await table();
    shiftClick(1, 1);
    fireEvent.pointerDown(canvas(), { ...mouse, shiftKey: true, ...cell(3, 3) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(6, 6) });
    const box = document.querySelector('.piece-marquee');
    expect(box?.getAttribute('x')).toBe(String(fit.x + 3.5 * fit.cellPx));
    expect(box?.getAttribute('width')).toBe(String(3 * fit.cellPx));
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(6, 6) });
    expect(document.querySelector('.piece-marquee')).toBeNull();
    expect(chosen()).toBe(2);
    expect(status()).toBe('Elegidas 2 fichas.');
  });

  test('a box drawn backwards covers the same cells', async () => {
    await table();
    fireEvent.pointerDown(canvas(), { ...mouse, shiftKey: true, ...cell(6, 6) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(0, 0) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(0, 0) });
    expect(chosen()).toBe(2);
  });

  test('a box that covers nothing chooses nothing', async () => {
    await table();
    fireEvent.pointerDown(canvas(), { ...mouse, shiftKey: true, ...cell(6, 0) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(7, 2) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(7, 2) });
    expect(chosen()).toBe(0);
  });

  test('a drag that is cancelled leaves no box and chooses nothing', async () => {
    await table();
    fireEvent.pointerDown(canvas(), { ...mouse, shiftKey: true, ...cell(0, 0) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(6, 6) });
    fireEvent.pointerCancel(canvas(), { ...mouse });
    expect(document.querySelector('.piece-marquee')).toBeNull();
    expect(chosen()).toBe(0);
  });

  test('a little shake of the hand is a click, not a box', async () => {
    await table();
    fireEvent.pointerDown(canvas(), { ...mouse, shiftKey: true, ...cell(1, 1) });
    fireEvent.pointerMove(canvas(), {
      ...mouse,
      clientX: cell(1, 1).clientX + 2,
      clientY: cell(1, 1).clientY,
    });
    expect(document.querySelector('.piece-marquee')).toBeNull();
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(1, 1) });
    expect(chosen()).toBe(1);
  });

  test('without Shift a token is carried as always, and nothing is chosen', async () => {
    await table();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(4, 4) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(4, 4) });
    expect(chosen()).toBe(0);
  });

  test('the choosing mode does it with a plain touch, for a finger', async () => {
    await table();
    const mode = tool('Elegir fichas');
    expect(mode.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(mode);
    expect(mode.getAttribute('aria-pressed')).toBe('true');
    const finger = { pointerType: 'touch', button: 0, pointerId: 2 };
    fireEvent.pointerDown(canvas(), { ...finger, ...cell(4, 4) });
    fireEvent.pointerUp(canvas(), { ...finger, ...cell(4, 4) });
    expect(chosen()).toBe(1);
    fireEvent.click(mode);
    expect(mode.getAttribute('aria-pressed')).toBe('false');
  });

  test('the keyboard chooses the token in hand with S, and Escape lets them all go', async () => {
    await table();
    key('Enter');
    key('Enter');
    key('s');
    expect(chosen()).toBe(1);
    key('s');
    expect(chosen()).toBe(0);
    key('s');
    key('Escape');
    expect(chosen()).toBe(1);
    key('Escape');
    expect(chosen()).toBe(0);
    expect(status()).toBe('Ninguna ficha elegida.');
  });

  test('S with no token in hand says to pick one first', async () => {
    await table();
    key('s');
    expect(status()).toMatch(/^Elige antes alguna ficha/);
  });

  test('a token that is gone from the board is no longer chosen', async () => {
    const world = await table();
    chooseBoth();
    store(world).board.tokens.splice(0, 1);
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() => expect(chosen()).toBe(1));
    key('c', { ctrlKey: true });
    expect(status()).toBe('Copiada 1 ficha.');
  });

  test('from another point of view nothing is chosen: some tokens would be missing', async () => {
    const world = await table();
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), {
      target: { value: 'party' },
    });
    await waitFor(() => expect(world.gateway.views.at(-1)?.viewer).toBe('party'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(document.querySelector('.table-board-stage')?.getAttribute('aria-busy')).toBeNull();
    shiftClick(1, 1);
    expect(chosen()).toBe(0);
    key('c', { ctrlKey: true });
    expect(status()).toMatch(/^Para elegir, copiar o pegar fichas mira el tablero como Máster/);
    key('s');
    expect(status()).toMatch(/^Para elegir, copiar o pegar/);
    key('v', { ctrlKey: true });
    expect(status()).toMatch(/^Para elegir, copiar o pegar/);
  });
});

describe('copying and cutting', () => {
  test('with nothing chosen says to choose first, and keeps nothing', async () => {
    await table();
    key('c', { ctrlKey: true });
    expect(status()).toMatch(/^Elige antes alguna ficha/);
    key('x', { ctrlKey: true });
    expect(status()).toMatch(/^Elige antes alguna ficha/);
    expect(sessionStorage.length).toBe(0);
  });

  test('Ctrl+C keeps the formation in this tab, and the browser does not copy', async () => {
    const world = await table();
    chooseBoth();
    const event = new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, cancelable: true });
    fireEvent(canvas(), event);
    expect(event.defaultPrevented).toBe(true);
    expect(status()).toBe('Copiadas 2 fichas.');
    expect(
      JSON.parse(sessionStorage.getItem(clipboardKey(world.campaignId)) as string),
    ).toStrictEqual({
      formation: [
        {
          label: 'Aldara',
          side: 'party',
          category: 'medium',
          ambientScript: null,
          monsterId: null,
          speedFeet: 30,
          hidden: false,
          noticeDc: null,
          ownerId: BEN,
          characterId: null,
          dx: 0,
          dy: 0,
        },
        {
          label: 'Orco',
          side: 'foe',
          category: 'medium',
          ambientScript: null,
          monsterId: null,
          speedFeet: 30,
          hidden: false,
          noticeDc: null,
          ownerId: null,
          characterId: null,
          dx: 3,
          dy: 3,
        },
      ],
      cut: null,
    });
    expect(localStorage.length).toBe(0);
    expect(store(world).board.tokens).toHaveLength(2);
  });

  test('more tokens than a paste holds are not copied, and it says how many were chosen', async () => {
    const world = await tableWorld('gm', [
      { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
    ]);
    const free = Array.from({ length: 64 }, (_, n) => ({ x: n % 8, y: Math.floor(n / 8) })).filter(
      ({ x, y }) => !(x === 1 && y === 1) && !(x === 4 && y === 4),
    );
    store(world).board.tokens.push(
      ...free.slice(0, 39).map(({ x, y }, n) =>
        boardToken({
          id: `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
          side: 'foe',
          ownerId: null,
          x,
          y,
        }),
      ),
    );
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
    });
    await screen.findByRole('application');
    openMapTools();
    await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
    fireEvent.pointerDown(canvas(), { ...mouse, shiftKey: true, ...cell(0, 0) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(7, 7) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(7, 7) });
    expect(status()).toBe('Elegidas 41 fichas.');
    key('c', { ctrlKey: true });
    expect(status()).toBe('Se pueden copiar hasta 40 fichas de una vez y has elegido 41.');
    key('x', { ctrlKey: true });
    expect(status()).toBe('Se pueden copiar hasta 40 fichas de una vez y has elegido 41.');
    expect(sessionStorage.length).toBe(0);
  });

  test('the button and the Meta key do the same, for a touch and a Mac', async () => {
    await table();
    chooseBoth();
    fireEvent.click(tool('Copiar las fichas elegidas'));
    expect(status()).toBe('Copiadas 2 fichas.');
    key('x', { metaKey: true });
    expect(status()).toBe('Cortadas 2 fichas: se quitarán del tablero cuando las pegues.');
    fireEvent.click(tool('Cortar las fichas elegidas'));
    expect(status()).toBe('Cortadas 2 fichas: se quitarán del tablero cuando las pegues.');
  });

  test('the buttons that need tokens or a clipboard say they are not there yet', async () => {
    await table();
    for (const name of ['Copiar las fichas elegidas', 'Cortar las fichas elegidas']) {
      expect(tool(name).getAttribute('aria-disabled')).toBe('true');
    }
    expect(tool('Pegar las fichas').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(tool('Pegar las fichas'));
    expect(status()).toBe('No hay fichas copiadas: elige algunas y pulsa Copiar.');
    chooseBoth();
    fireEvent.click(tool('Copiar las fichas elegidas'));
    expect(tool('Copiar las fichas elegidas').getAttribute('aria-disabled')).toBeNull();
    expect(tool('Pegar las fichas').getAttribute('aria-disabled')).toBeNull();
  });

  test('other Ctrl combinations are left to the browser', async () => {
    await table();
    for (const name of ['a', 'z']) {
      const event = new KeyboardEvent('keydown', { key: name, ctrlKey: true, cancelable: true });
      fireEvent(canvas(), event);
      expect(event.defaultPrevented).toBe(false);
    }
    const alt = new KeyboardEvent('keydown', {
      key: 'c',
      ctrlKey: true,
      altKey: true,
      cancelable: true,
    });
    fireEvent(canvas(), alt);
    expect(alt.defaultPrevented).toBe(false);
    expect(status()).toBe('');
  });

  test('a clipboard of another visit is still there on a new one', async () => {
    await table();
    chooseBoth();
    key('c', { ctrlKey: true });
    cleanup();
    await table();
    expect(tool('Pegar las fichas').getAttribute('aria-disabled')).toBeNull();
  });
});

describe('pasting', () => {
  /** Chooses both tokens, copies them and starts pasting. */
  async function copied(boards = [{ id: A, name: 'La cripta' }]) {
    const world = await table('gm', boards);
    chooseBoth();
    key('c', { ctrlKey: true });
    return world;
  }

  test('Ctrl+V with nothing copied says so', async () => {
    await table();
    key('v', { ctrlKey: true });
    expect(status()).toBe('No hay fichas copiadas: elige algunas y pulsa Copiar.');
  });

  test('Ctrl+V starts it: the tokens show where they would land, with a bar to paste or leave', async () => {
    await copied();
    key('v', { ctrlKey: true });
    expect(status()).toMatch(/^Pegando 2 fichas: elige la casilla/);
    expect(landing()).toBe(2);
    const bar = screen.getByRole('group', { name: 'Pegar las fichas' });
    expect(
      within(bar)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toStrictEqual(['Pegar aquí', 'Cancelar']);
  });

  test('the arrows move the formation, kept whole on the map', async () => {
    await copied();
    key('v', { ctrlKey: true });
    const before = document.querySelector('.piece-pasting')?.getAttribute('x');
    key('ArrowLeft');
    expect(document.querySelector('.piece-pasting')?.getAttribute('x')).toBe(
      String(Number(before) - fit.cellPx),
    );
    for (let step = 0; step < 12; step++) key('ArrowRight');
    const marks = [...document.querySelectorAll('.piece-pasting')];
    expect(marks.map((mark) => mark.getAttribute('x'))).toStrictEqual([
      String(fit.x + 4 * fit.cellPx),
      String(fit.x + 7 * fit.cellPx),
    ]);
  });

  test('a tap picks the cell of the corner, and the other tokens go with it', async () => {
    await copied();
    key('v', { ctrlKey: true });
    const finger = { pointerType: 'touch', button: 0, pointerId: 3 };
    fireEvent.pointerDown(canvas(), { ...finger, ...cell(0, 0) });
    fireEvent.pointerUp(canvas(), { ...finger, ...cell(0, 0) });
    expect(
      [...document.querySelectorAll('.piece-pasting')].map((mark) => mark.getAttribute('y')),
    ).toStrictEqual([String(fit.y), String(fit.y + 3 * fit.cellPx)]);
  });

  test('every step says the cell it would land on, and how many tokens do not fit where they are wanted', async () => {
    await copied();
    key('v', { ctrlKey: true });
    const finger = { pointerType: 'touch', button: 0, pointerId: 3 };
    fireEvent.pointerDown(canvas(), { ...finger, ...cell(1, 1) });
    fireEvent.pointerUp(canvas(), { ...finger, ...cell(1, 1) });
    expect(status()).toBe(
      'Columna 2, fila 2. 2 no caben donde toca y irán a la casilla libre más cercana.',
    );
    key('ArrowRight');
    expect(status()).toBe('Columna 3, fila 2.');
    fireEvent.pointerDown(canvas(), { ...finger, ...cell(4, 4) });
    fireEvent.pointerUp(canvas(), { ...finger, ...cell(4, 4) });
    expect(status()).toBe(
      'Columna 5, fila 5. Una no cabe donde toca y irá a la casilla libre más cercana.',
    );
  });

  test('Escape, or the button, leaves it and says so', async () => {
    await copied();
    key('v', { ctrlKey: true });
    key('Escape');
    expect(landing()).toBe(0);
    expect(status()).toBe('Has dejado de pegar las fichas.');
    key('v', { ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('group', { name: 'Pegar las fichas' })).toBeNull();
  });

  test('on the same board puts the copies in one request; those with no room go to the nearest free cell, and it says so', async () => {
    const world = await copied();
    const placeMany = vi.spyOn(world.gateway, 'placeMany');
    key('v', { ctrlKey: true });
    for (let step = 0; step < 12; step++) key('ArrowRight');
    for (let step = 0; step < 12; step++) key('ArrowDown');
    await act(async () => {
      key('Enter');
    });
    await waitFor(() => expect(store(world).board.tokens).toHaveLength(4));
    expect(placeMany).toHaveBeenCalledTimes(1);
    const added = store(world).board.tokens.slice(2);
    expect(added.map((token) => [token.label, token.ownerId, token.side])).toStrictEqual([
      ['Aldara', BEN, 'party'],
      ['Orco', null, 'foe'],
    ]);
    expect(added[0]).not.toMatchObject({ x: 4, y: 4 });
    expect(added[1]).toMatchObject({ x: 7, y: 7 });
    await waitFor(() =>
      expect(status()).toBe(
        'Pegadas 2 fichas. Una no cabía donde tocaba y se ha puesto en la casilla libre más cercana.',
      ),
    );
    expect(landing()).toBe(0);
    expect(store(world).board.tokens).toHaveLength(4);
  });

  test('on the board of another, in one request that moves its version once', async () => {
    const world = await tableWorld('gm', [
      { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
      { id: B, name: 'El bosque', map: { ...openMap(8, 8), fog: false } },
    ]);
    ownedByBen(world);
    store(world, B).board.tokens.splice(0);
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
    });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
    chooseBoth();
    key('c', { ctrlKey: true });
    fireEvent.change(screen.getByRole('combobox', { name: 'Tablero' }), { target: { value: B } });
    await screen.findByRole('application', { name: /^Tablero El bosque/ });
    await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
    const version = store(world, B).board.version;
    key('v', { ctrlKey: true });
    for (let step = 0; step < 12; step++) key('ArrowLeft');
    for (let step = 0; step < 12; step++) key('ArrowUp');
    await act(async () => {
      key('Enter');
    });
    await waitFor(() => expect(store(world, B).board.tokens).toHaveLength(2));
    expect(
      store(world, B).board.tokens.map((token) => [token.label, token.x, token.y]),
    ).toStrictEqual([
      ['Aldara', 0, 0],
      ['Orco', 3, 3],
    ]);
    expect(store(world, B).board.version).toBe(version + 1);
    expect(store(world).board.tokens).toHaveLength(2);
    await waitFor(() => expect(status()).toBe('Pegadas 2 fichas.'));
    expect(sessionStorage.getItem(clipboardKey(world.campaignId))).not.toBeNull();
  });

  test('the button pastes too, and a second press while it is on its way sends nothing more', async () => {
    const world = await copied();
    const placeMany = vi.spyOn(world.gateway, 'placeMany');
    key('v', { ctrlKey: true });
    const paste = screen.getByRole('button', { name: 'Pegar aquí' });
    await act(async () => {
      fireEvent.click(paste);
      fireEvent.click(paste);
    });
    await waitFor(() => expect(store(world).board.tokens.length).toBeGreaterThan(2));
    expect(placeMany).toHaveBeenCalledTimes(1);
  });

  test('when the point of view changes while pasting, confirming asks to look at the whole board and sends nothing', async () => {
    const world = await copied();
    const placeMany = vi.spyOn(world.gateway, 'placeMany');
    key('v', { ctrlKey: true });
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), {
      target: { value: 'party' },
    });
    await waitFor(() => expect(world.gateway.views.at(-1)?.viewer).toBe('party'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    key('Enter');
    expect(status()).toMatch(/^Para elegir, copiar o pegar fichas mira el tablero como Máster/);
    expect(placeMany).not.toHaveBeenCalled();
  });

  test('a formation that finds no room anywhere is not sent', async () => {
    const world = await tableWorld('gm', [
      { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
    ]);
    store(world).board.tokens.push(
      ...[
        { x: 3, y: 3 },
        { x: 4, y: 3 },
        { x: 3, y: 4 },
      ].map(({ x, y }, n) =>
        boardToken({
          id: `c0000000-0000-4000-8000-00000000000${n}`,
          side: 'foe',
          ownerId: null,
          x,
          y,
        }),
      ),
    );
    sessionStorage.setItem(
      clipboardKey(world.campaignId),
      JSON.stringify({
        formation: [
          {
            label: 'Dragón',
            side: 'foe',
            category: 'gargantuan',
            ambientScript: null,
            monsterId: null,
            speedFeet: 30,
            hidden: false,
            noticeDc: null,
            ownerId: null,
            characterId: null,
            dx: 0,
            dy: 0,
          },
        ],
        cut: null,
      }),
    );
    const placeMany = vi.spyOn(world.gateway, 'placeMany');
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
    });
    await screen.findByRole('application');
    openMapTools();
    await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
    key('v', { ctrlKey: true });
    expect(landing()).toBe(0);
    key('ArrowRight');
    expect(status()).toBe('No queda sitio en este tablero para pegar todas las fichas.');
    key('Enter');
    expect(placeMany).not.toHaveBeenCalled();
    expect(status()).toBe('No queda sitio en este tablero para pegar todas las fichas.');
    expect(screen.getByRole('group', { name: 'Pegar las fichas' })).toBeTruthy();
  });

  test('a refusal tells why, keeps the paste in hand and the clipboard, and writes nothing', async () => {
    const world = await copied();
    store(world).failNextPlace('limit');
    key('v', { ctrlKey: true });
    await act(async () => {
      key('Enter');
    });
    await waitFor(() => expect(status()).toMatch(/abarrotado/));
    expect(store(world).board.tokens).toHaveLength(2);
    expect(landing()).toBe(2);
    expect(sessionStorage.getItem(clipboardKey(world.campaignId))).not.toBeNull();
  });
});

describe('cutting on the same board', () => {
  test('the tokens being cut are not in the way: they can be put back on their own cells', async () => {
    const world = await table();
    chooseBoth();
    key('x', { ctrlKey: true });
    key('v', { ctrlKey: true });
    const finger = { pointerType: 'touch', button: 0, pointerId: 3 };
    fireEvent.pointerDown(canvas(), { ...finger, ...cell(1, 1) });
    fireEvent.pointerUp(canvas(), { ...finger, ...cell(1, 1) });
    expect(status()).toBe('Columna 2, fila 2.');
    expect(document.querySelectorAll('.piece-pasting[data-moved]')).toHaveLength(0);
    await act(async () => {
      key('Enter');
    });
    await waitFor(() =>
      expect(status()).toBe('Pegadas 2 fichas. Se han quitado del tablero de origen.'),
    );
    expect(store(world).board.tokens.map((token) => [token.label, token.x, token.y])).toStrictEqual(
      [
        ['Aldara', 1, 1],
        ['Orco', 4, 4],
      ],
    );
    expect(store(world).board.tokens.map((token) => token.id)).not.toContain(ANA);
  });
});

describe('cutting', () => {
  async function twoBoards() {
    const world = await tableWorld('gm', [
      { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
      { id: B, name: 'El bosque', map: { ...openMap(8, 8), fog: false } },
    ]);
    ownedByBen(world);
    store(world, B).board.tokens.splice(0);
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
    });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
    chooseBoth();
    key('x', { ctrlKey: true });
    fireEvent.change(screen.getByRole('combobox', { name: 'Tablero' }), { target: { value: B } });
    await screen.findByRole('application', { name: /^Tablero El bosque/ });
    await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
    key('v', { ctrlKey: true });
    return world;
  }

  test('keeps the tokens on their board until they are pasted', async () => {
    const world = await twoBoards();
    expect(store(world).board.tokens).toHaveLength(2);
    expect(store(world, B).board.tokens).toHaveLength(0);
  });

  test('takes them off the board they came from after the paste has worked, and empties the clipboard', async () => {
    const world = await twoBoards();
    await act(async () => {
      key('Enter');
    });
    await waitFor(() => expect(store(world, B).board.tokens).toHaveLength(2));
    await waitFor(() => expect(store(world).board.tokens).toHaveLength(0));
    await waitFor(() =>
      expect(status()).toBe('Pegadas 2 fichas. Se han quitado del tablero de origen.'),
    );
    expect(sessionStorage.getItem(clipboardKey(world.campaignId))).toBeNull();
    openMapTools();
    expect(tool('Pegar las fichas').getAttribute('aria-disabled')).toBe('true');
  });

  test('takes nothing off when the paste is refused', async () => {
    const world = await twoBoards();
    store(world, B).failNextPlace('limit');
    await act(async () => {
      key('Enter');
    });
    await waitFor(() => expect(status()).toMatch(/abarrotado/));
    expect(store(world).board.tokens).toHaveLength(2);
    expect(sessionStorage.getItem(clipboardKey(world.campaignId))).not.toBeNull();
  });

  test('says how far it got when the removal fails, and the paste stays', async () => {
    const world = await twoBoards();
    const remove = world.gateway.remove;
    let calls = 0;
    world.gateway.remove = async (request) => {
      calls += 1;
      return calls === 1 ? remove(request) : { ok: false, error: 'network' };
    };
    await act(async () => {
      key('Enter');
    });
    await waitFor(() =>
      expect(status()).toMatch(/^Pegadas 2 fichas\. No se han podido quitar todas/),
    );
    expect(status()).toMatch(/\(1 de 2\)/);
    expect(store(world, B).board.tokens).toHaveLength(2);
    expect(store(world).board.tokens).toHaveLength(1);
  });
});

describe('a player', () => {
  test('has no tools for tokens and the keys do nothing', async () => {
    await table('player');
    expect(screen.queryByRole('button', { name: 'Elegir fichas' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copiar las fichas elegidas' })).toBeNull();
    shiftClick(1, 1);
    expect(chosen()).toBe(0);
    for (const name of ['c', 'x', 'v']) {
      const event = new KeyboardEvent('keydown', { key: name, ctrlKey: true, cancelable: true });
      fireEvent(canvas(), event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(sessionStorage.length).toBe(0);
  });
});

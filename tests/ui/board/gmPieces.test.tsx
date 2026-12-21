import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import { openMap } from '../../domain/board/moveFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const BEN = 'e0000000-0000-4000-8000-0000000000b1';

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
const canvas = () => screen.getByRole('application');
const status = () => document.querySelector('.table-board-status')?.textContent;
const stageBox = () => document.querySelector('.table-board-stage') as HTMLElement;
const store = (world: TableWorld) =>
  (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const tokens = (world: TableWorld) => store(world).board.tokens;
const panel = () => document.querySelector('.table-pieces') as HTMLElement;

async function table(role: 'gm' | 'player' = 'gm', withSeat = true) {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  if (withSeat && role === 'gm') await world.seat(BEN, 'Bran', 'Ben');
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

/** A drag and drop as the browser makes it: the data of a drag event is not there in jsdom. */
function dropAt(target: Element, at: { clientX: number; clientY: number }) {
  const over = createEvent.dragOver(target);
  Object.assign(over, at);
  fireEvent(target, over);
  const dropped = createEvent.drop(target);
  Object.assign(dropped, at);
  fireEvent(target, dropped);
  return { over, dropped };
}

const chipOf = (name: string) =>
  within(panel())
    .getAllByText(name)
    .find((element) => element.classList.contains('piece-chip')) as HTMLElement;

const screenReporting = (query: string, matches: boolean) =>
  ({
    matches,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }) as unknown as MediaQueryList;

describe('the panel of pieces', () => {
  test('is the game master’s, and a player has none', async () => {
    await table('player');
    expect(panel()).toBeNull();
  });

  test('lists, by person, the characters cast with no token, each with a place button', async () => {
    await table();
    await within(panel()).findByRole('heading', { name: 'Colocar personajes' });
    await waitFor(() => expect(chipOf('Bran')).toBeTruthy());
    expect(within(panel()).getByRole('button', { name: 'Colocar a Bran' })).toBeTruthy();
  });

  test('groups them under the person of the seat and marks the principal', async () => {
    await table();
    const group = await within(panel()).findByRole('group', { name: 'Ben' });
    expect(within(group).getByText('Bran')).toBeTruthy();
    expect(within(group).getByText('principal')).toBeTruthy();
  });

  test('marks only the principal of a seat with several characters cast', async () => {
    const world = await tableWorld('gm', [{ id: A, name: 'La cripta' }]);
    await world.seat(BEN, 'Bran', 'Ben');
    await world.cast(BEN, 'Cora');
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
    });
    await screen.findByRole('application');
    const group = await within(panel()).findByRole('group', { name: 'Ben' });
    await waitFor(() => expect(within(group).getByText('Cora')).toBeTruthy());
    expect(within(group).getAllByText('principal')).toHaveLength(1);
    expect(group.textContent).toMatch(/Bran.*principal.*Cora/s);
  });

  test('says so when every cast character has its token', async () => {
    const world = await tableWorld('gm', [{ id: A, name: 'La cripta' }]);
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
    });
    await screen.findByRole('application');
    expect(await within(panel()).findByText(/ya están en el tablero/)).toBeTruthy();
  });

  test('offers to place the cast, with how many are left, and opens the panel from the toolbar', async () => {
    await table();
    fireEvent.click(screen.getByRole('button', { name: 'Fichas', expanded: true }));
    expect(document.querySelector('.table-pieces')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Colocar personajes (1)' }));
    expect(panel()).toBeTruthy();
  });

  test('offers no placing of the cast to a player, nor when everyone is on the board', async () => {
    await table('player');
    expect(screen.queryByRole('button', { name: /^Colocar personajes/ })).toBeNull();
    cleanup();
    await table('gm', false);
    expect(screen.queryByRole('button', { name: /^Colocar personajes/ })).toBeNull();
  });

  test('keeps the map tools behind one button, shut until asked', async () => {
    await table();
    expect(screen.queryByRole('button', { name: 'Niebla' })).toBeNull();
    const opener = screen.getByRole('button', { name: 'Herramientas del mapa', expanded: false });
    fireEvent.click(opener);
    expect(screen.getByRole('button', { name: 'Niebla' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Secretos' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas del mapa', expanded: true }));
    expect(screen.queryByRole('button', { name: 'Niebla' })).toBeNull();
  });

  test('docks beside the stage, open on a wide screen', async () => {
    await table();
    expect(panel().tagName).toBe('ASIDE');
    expect(stageBox().contains(panel())).toBe(false);
    expect(panel().closest('.table-board-side')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Fichas', expanded: true }).getAttribute('aria-controls'),
    ).toBe(panel().id);
  });

  test('folds to its button in the toolbar and opens again from it', async () => {
    await table();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Cerrar las fichas' }));
    expect(document.querySelector('.table-pieces')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Fichas', expanded: false }));
    expect(document.querySelector('.table-pieces')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Fichas', expanded: true }));
    expect(document.querySelector('.table-pieces')).toBeNull();
  });

  test('is closed by default on a narrow screen', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => screenReporting(query, false));
    await table();
    expect(document.querySelector('.table-pieces')).toBeNull();
    expect(screen.getByRole('button', { name: 'Fichas', expanded: false })).toBeTruthy();
  });

  test('gets out of the way of the map when a piece is placed on a narrow screen', async () => {
    const wide = vi
      .spyOn(window, 'matchMedia')
      .mockImplementation((query) => screenReporting(query, true));
    await table();
    wide.mockImplementation((query) => screenReporting(query, false));
    fireEvent.click(within(panel()).getByRole('button', { name: 'Colocar a Ficha del grupo' }));
    expect(document.querySelector('.table-pieces')).toBeNull();
    expect(document.querySelector('.table-placing-bar')).not.toBeNull();
  });

  test('stays open for placing on a wide screen', async () => {
    await table();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Colocar a Ficha del grupo' }));
    expect(document.querySelector('.table-pieces')).not.toBeNull();
  });

  test('is open when the screen reports it is wide', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
      screenReporting(query, query === '(min-width: 90rem)'),
    );
    await table();
    expect(document.querySelector('.table-pieces')).not.toBeNull();
  });

  test('has no button for a player', async () => {
    await table('player');
    expect(screen.queryByRole('button', { name: 'Fichas' })).toBeNull();
  });

  test('offers a new ally, foe, neutral or scenery of any size', async () => {
    await table();
    const kinds = within(within(panel()).getByLabelText('Tipo'))
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(kinds).toStrictEqual(['Del grupo', 'Hostil', 'Neutral', 'Escenario']);
    const sizes = within(within(panel()).getByLabelText('Tamaño')).getAllByRole('option');
    expect(sizes).toHaveLength(6);
  });

  test('names the new piece after its kind until it is named', async () => {
    await table();
    expect(chipOf('Ficha del grupo')).toBeTruthy();
    fireEvent.change(within(panel()).getByLabelText('Tipo'), { target: { value: 'foe' } });
    expect(chipOf('Ficha hostil')).toBeTruthy();
    fireEvent.input(within(panel()).getByLabelText('Nombre'), { target: { value: 'Orco' } });
    expect(chipOf('Orco')).toBeTruthy();
  });
});

describe('a new piece from the bestiary', () => {
  const box = () => within(panel()).findByRole('combobox', { name: 'Buscar monstruo' });
  const origin = (name: string) => within(panel()).getByRole('button', { name });

  test('is generic until the bestiary is asked for, and it is loaded only then', async () => {
    await table();
    expect(origin('Genérico').getAttribute('aria-pressed')).toBe('true');
    expect(origin('Del bestiario').getAttribute('aria-pressed')).toBe('false');
    expect(within(panel()).queryByRole('combobox', { name: 'Buscar monstruo' })).toBeNull();
    fireEvent.click(origin('Del bestiario'));
    expect(within(panel()).getByText('Abriendo el bestiario…')).toBeTruthy();
    expect(await box()).toBeTruthy();
    expect(origin('Del bestiario').getAttribute('aria-pressed')).toBe('true');
  });

  test('a monster fills the name, the size and the hostile kind', async () => {
    await table();
    fireEvent.click(origin('Del bestiario'));
    const search = await box();
    fireEvent.focus(search);
    fireEvent.click(within(panel()).getByRole('option', { name: /Dragón rojo adulto/ }));
    expect((within(panel()).getByLabelText('Nombre') as HTMLInputElement).value).toBe(
      'Dragón rojo adulto',
    );
    expect((within(panel()).getByLabelText('Tamaño') as HTMLSelectElement).value).toBe('huge');
    expect((within(panel()).getByLabelText('Tipo') as HTMLSelectElement).value).toBe('foe');
    expect(chipOf('Dragón rojo adulto')).toBeTruthy();
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(
      within(panel())
        .getByRole('option', { name: /Dragón rojo adulto/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
  });

  test('the piece made from a monster is placed with its name and size', async () => {
    const world = await table();
    fireEvent.click(origin('Del bestiario'));
    fireEvent.focus(await box());
    fireEvent.click(within(panel()).getByRole('option', { name: /Goblin/ }));
    fireEvent.dragStart(chipOf('Goblin'));
    dropAt(stageBox(), cell(2, 2));
    await waitFor(() => expect(tokens(world).some((token) => token.label === 'Goblin')).toBe(true));
    expect(tokens(world).find((token) => token.label === 'Goblin')).toMatchObject({
      side: 'foe',
      category: 'small',
      monsterId: 'goblin',
    });
  });

  test('a generic piece is placed with no creature', async () => {
    const world = await table();
    fireEvent.input(within(panel()).getByLabelText('Nombre'), { target: { value: 'Orco' } });
    fireEvent.dragStart(chipOf('Orco'));
    dropAt(stageBox(), cell(2, 2));
    await waitFor(() => expect(tokens(world).some((token) => token.label === 'Orco')).toBe(true));
    expect(tokens(world).find((token) => token.label === 'Orco')?.monsterId).toBeNull();
  });

  test('changing the origin clears the name and the chosen monster; pressing the same keeps them', async () => {
    await table();
    fireEvent.click(origin('Del bestiario'));
    fireEvent.focus(await box());
    fireEvent.click(within(panel()).getByRole('option', { name: /Goblin/ }));
    fireEvent.click(origin('Del bestiario'));
    expect((within(panel()).getByLabelText('Nombre') as HTMLInputElement).value).toBe('Goblin');
    fireEvent.click(origin('Genérico'));
    expect((within(panel()).getByLabelText('Nombre') as HTMLInputElement).value).toBe('');
    expect(within(panel()).queryByRole('combobox', { name: 'Buscar monstruo' })).toBeNull();
    fireEvent.click(origin('Del bestiario'));
    const search = await box();
    fireEvent.focus(search);
    expect(
      within(panel())
        .getByRole('option', { name: /Goblin/ })
        .getAttribute('aria-selected'),
    ).toBe('false');
  });
});

describe('dragging a piece onto the map', () => {
  test('places the character of a seat on the cell it is dropped on, owned by the person', async () => {
    const world = await table();
    await waitFor(() => expect(chipOf('Bran')).toBeTruthy());
    fireEvent.dragStart(chipOf('Bran'));
    const { over } = dropAt(stageBox(), cell(5, 2));
    expect(over.defaultPrevented).toBe(true);
    await waitFor(() => expect(tokens(world).some((token) => token.label === 'Bran')).toBe(true));
    expect(tokens(world).find((token) => token.label === 'Bran')).toMatchObject({
      side: 'party',
      ownerId: BEN,
      x: 5,
      y: 2,
    });
    await waitFor(() => expect(status()).toBe('La ficha «Bran» entra en el tablero.'));
    await waitFor(() =>
      expect(within(panel()).queryByRole('button', { name: 'Colocar a Bran' })).toBeNull(),
    );
  });

  test('places a new foe with its name and size, pulled in so that it fits', async () => {
    const world = await table();
    fireEvent.change(within(panel()).getByLabelText('Tipo'), { target: { value: 'foe' } });
    fireEvent.input(within(panel()).getByLabelText('Nombre'), { target: { value: 'Ogro' } });
    fireEvent.change(within(panel()).getByLabelText('Tamaño'), { target: { value: 'large' } });
    fireEvent.dragStart(chipOf('Ogro'));
    dropAt(stageBox(), cell(7, 7));
    await waitFor(() => expect(tokens(world).some((token) => token.label === 'Ogro')).toBe(true));
    expect(tokens(world).find((token) => token.label === 'Ogro')).toMatchObject({
      side: 'foe',
      category: 'large',
      size: 2,
      x: 6,
      y: 6,
    });
  });

  test('a second drop while the first is still being answered sends nothing', async () => {
    const world = await table();
    const real = world.gateway.place;
    let answer: () => void = () => {};
    const places = vi.fn(
      (request: Parameters<typeof real>[0]) =>
        new Promise<Awaited<ReturnType<typeof real>>>((resolve) => {
          answer = () => resolve(real(request));
        }),
    );
    world.gateway.place = places;
    fireEvent.dragStart(chipOf('Ficha del grupo'));
    dropAt(stageBox(), cell(6, 6));
    fireEvent.dragStart(chipOf('Ficha del grupo'));
    dropAt(stageBox(), cell(7, 7));
    expect(places).toHaveBeenCalledTimes(1);
    await act(async () => answer());
    await waitFor(() =>
      expect(tokens(world).filter((t) => t.x === 6 && t.y === 6)).toHaveLength(1),
    );
    expect(tokens(world).some((t) => t.x === 7 && t.y === 7)).toBe(false);
  });

  describe('while it is dragged over the map', () => {
    const hover = (at: { clientX: number; clientY: number }) => {
      const over = createEvent.dragOver(stageBox());
      Object.assign(over, at);
      fireEvent(stageBox(), over);
    };
    const preview = () => document.querySelector('.piece-placing');

    test('shows the cell it would land in, and follows the pointer', async () => {
      await table();
      fireEvent.dragStart(chipOf('Ficha del grupo'));
      hover(cell(5, 2));
      expect(preview()?.getAttribute('x')).toBe(String(fit.x + 5 * fit.cellPx));
      expect(preview()?.getAttribute('y')).toBe(String(fit.y + 2 * fit.cellPx));
      hover(cell(5, 2));
      hover(cell(6, 3));
      expect(preview()?.getAttribute('x')).toBe(String(fit.x + 6 * fit.cellPx));
      expect(preview()?.getAttribute('y')).toBe(String(fit.y + 3 * fit.cellPx));
    });

    test('shows nothing off the map', async () => {
      await table();
      fireEvent.dragStart(chipOf('Ficha del grupo'));
      hover(cell(5, 2));
      hover({ clientX: -50, clientY: -50 });
      expect(preview()).toBeNull();
    });

    test('goes when the drag ends or the piece is dropped', async () => {
      await table();
      fireEvent.dragStart(chipOf('Ficha del grupo'));
      hover(cell(5, 2));
      fireEvent.dragEnd(chipOf('Ficha del grupo'));
      expect(preview()).toBeNull();
      fireEvent.dragStart(chipOf('Ficha del grupo'));
      hover(cell(5, 2));
      dropAt(stageBox(), cell(5, 2));
      expect(preview()).toBeNull();
    });

    test('is not shown when nothing is being dragged', async () => {
      await table();
      hover(cell(5, 2));
      expect(preview()).toBeNull();
    });
  });

  test('refuses a drop off the map and places nothing', async () => {
    const world = await table();
    const before = tokens(world).length;
    fireEvent.dragStart(chipOf('Ficha del grupo'));
    dropAt(stageBox(), { clientX: -50, clientY: -50 });
    expect(status()).toBe('Esa ficha no cabe ahí: se sale del mapa. Elige otra casilla.');
    expect(tokens(world)).toHaveLength(before);
  });

  test('says why the server refused a cell, as with an occupied one', async () => {
    await table();
    fireEvent.dragStart(chipOf('Ficha del grupo'));
    dropAt(stageBox(), cell(1, 1));
    await waitFor(() =>
      expect(status()).toBe(
        'Esa casilla ya está ocupada: elige otra, o mueve antes la ficha que la ocupa.',
      ),
    );
  });

  test('a drop with nothing being dragged does nothing, and neither does one after the drag ended', async () => {
    const world = await table();
    const before = tokens(world).length;
    const { over } = dropAt(stageBox(), cell(5, 5));
    expect(over.defaultPrevented).toBe(false);
    fireEvent.dragStart(chipOf('Ficha del grupo'));
    fireEvent.dragEnd(chipOf('Ficha del grupo'));
    const again = dropAt(stageBox(), cell(5, 5));
    expect(again.over.defaultPrevented).toBe(false);
    expect(tokens(world)).toHaveLength(before);
    expect(status()).toBe('');
  });

  test('sets the name of the piece in the data of the drag', async () => {
    await table();
    const setData = vi.fn();
    const start = createEvent.dragStart(chipOf('Ficha del grupo'));
    Object.defineProperty(start, 'dataTransfer', { value: { setData } });
    fireEvent(chipOf('Ficha del grupo'), start);
    expect(setData).toHaveBeenCalledWith('text/plain', 'Ficha del grupo');
  });
});

describe('placing a piece with the keyboard', () => {
  const middle = () => ({
    x: Math.floor((400 - fit.x) / fit.cellPx),
    y: Math.floor((300 - fit.y) / fit.cellPx),
  });
  const placing = () => document.querySelector('.piece-placing');

  async function start() {
    const world = await table();
    await waitFor(() => expect(chipOf('Bran')).toBeTruthy());
    fireEvent.click(within(panel()).getByRole('button', { name: 'Colocar a Bran' }));
    return world;
  }

  test('starts in the middle of the screen, says what to do and hands the keys to the map', async () => {
    await start();
    expect(status()).toBe(
      'Colocando «Bran»: elige la casilla con las flechas o con un toque, Intro la coloca y Escape lo deja.',
    );
    expect(document.activeElement).toBe(canvas());
    expect(placing()?.getAttribute('x')).toBe(String(fit.x + middle().x * fit.cellPx));
  });

  test('the arrows move it a cell and Enter places it there', async () => {
    const world = await start();
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    fireEvent.keyDown(canvas(), { key: 'ArrowDown' });
    fireEvent.keyDown(canvas(), { key: 'ArrowLeft' });
    fireEvent.keyDown(canvas(), { key: 'ArrowUp' });
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    await act(async () => {
      fireEvent.keyDown(canvas(), { key: 'Enter' });
    });
    await waitFor(() => expect(tokens(world).some((token) => token.label === 'Bran')).toBe(true));
    expect(tokens(world).find((token) => token.label === 'Bran')).toMatchObject({
      x: middle().x + 1,
      y: middle().y,
      ownerId: BEN,
    });
    await waitFor(() => expect(placing()).toBeNull());
  });

  test('the arrows do not pan the map meanwhile', async () => {
    await start();
    const before = placing()?.getAttribute('x');
    fireEvent.keyDown(canvas(), { key: 'ArrowLeft' });
    expect(placing()?.getAttribute('x')).toBe(String(Number(before) - fit.cellPx));
  });

  test('Escape leaves it', async () => {
    const world = await start();
    const before = tokens(world).length;
    fireEvent.keyDown(canvas(), { key: 'Escape' });
    expect(placing()).toBeNull();
    expect(status()).toBe('Has dejado de colocar la ficha.');
    expect(tokens(world)).toHaveLength(before);
  });

  test('other keys, and keys with a modifier, are not taken', async () => {
    await start();
    const letter = createEvent.keyDown(canvas(), { key: 'q' });
    fireEvent(canvas(), letter);
    expect(letter.defaultPrevented).toBe(false);
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
      const event = createEvent.keyDown(canvas(), { key: 'Enter', [modifier]: true });
      fireEvent(canvas(), event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(placing()).not.toBeNull();
  });

  test('a tap on the map chooses the cell, and keeps big pieces whole', async () => {
    await table();
    fireEvent.change(within(panel()).getByLabelText('Tamaño'), { target: { value: 'large' } });
    fireEvent.click(within(panel()).getByRole('button', { name: 'Colocar a Ficha del grupo' }));
    fireEvent.pointerDown(canvas(), {
      pointerType: 'touch',
      button: 0,
      pointerId: 1,
      ...cell(7, 7),
    });
    fireEvent.pointerUp(canvas(), { pointerType: 'touch', button: 0, pointerId: 1, ...cell(7, 7) });
    expect(placing()?.getAttribute('x')).toBe(String(fit.x + 6 * fit.cellPx));
    expect(placing()?.getAttribute('y')).toBe(String(fit.y + 6 * fit.cellPx));
  });

  test('a cell that is taken is refused and the piece is still in hand to try another', async () => {
    const world = await start();
    fireEvent.pointerDown(canvas(), {
      pointerType: 'touch',
      button: 0,
      pointerId: 1,
      ...cell(1, 1),
    });
    fireEvent.pointerUp(canvas(), { pointerType: 'touch', button: 0, pointerId: 1, ...cell(1, 1) });
    await act(async () => {
      fireEvent.keyDown(canvas(), { key: 'Enter' });
    });
    await waitFor(() => expect(status()).toMatch(/ya está ocupada/));
    expect(placing()).not.toBeNull();
    expect(tokens(world).some((token) => token.label === 'Bran')).toBe(false);
  });
});

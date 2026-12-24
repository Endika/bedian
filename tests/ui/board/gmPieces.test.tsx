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

  test('offers to place the cast, with how many are left, and opens the panel from the toolbar', async () => {
    await table();
    fireEvent.click(screen.getByRole('button', { name: 'Fichas', expanded: true }));
    expect(document.querySelector('.table-pieces')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Colocar personajes (1)' }));
    expect(panel()).toBeTruthy();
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

  test('keeps the less used tools behind «Más…», for a screen with little room, unless one is on', async () => {
    await table();
    const bar = document.querySelector('.table-board-bar') as HTMLElement;
    expect(bar.dataset.more).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Más…', expanded: false }));
    expect(bar.dataset.more).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Menos', expanded: true }));
    expect(bar.dataset.more).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas del mapa' }));
    expect(bar.dataset.more).toBe('true');
    expect(screen.queryByRole('button', { name: /^(Más…|Menos)$/ })).toBeNull();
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
    pickPerson('Tabernera');
    fireEvent.click(within(panel()).getByRole('button', { name: 'Colocar a Tabernera' }));
    expect(document.querySelector('.table-pieces')).toBeNull();
    expect(document.querySelector('.table-placing-bar')).not.toBeNull();
  });

  test('has no button for a player', async () => {
    await table('player');
    expect(screen.queryByRole('button', { name: 'Fichas' })).toBeNull();
  });

  test('makes nobody up without a face or a creature', async () => {
    await table();
    const headings = within(panel()).getAllByRole('heading', { level: 3 });
    expect(headings.map(({ textContent }) => textContent)).toStrictEqual([
      'Colocar personajes',
      'Bestias y enemigos',
      'Gente',
      'Ambiente',
    ]);
    expect(within(panel()).queryByLabelText('Nombre')).toBeNull();
  });
});

const pickCreature = async (name: RegExp) => {
  fireEvent.click(within(panel()).getByRole('button', { name: 'Abrir el bestiario' }));
  fireEvent.focus(await within(panel()).findByRole('combobox', { name: 'Buscar monstruo' }));
  fireEvent.click(within(panel()).getByRole('option', { name }));
};
const pickPerson = (name: string) => fireEvent.click(within(panel()).getByRole('radio', { name }));

describe('a creature of the bestiary', () => {
  test('is a foe of its size called after it, and the bestiary is loaded only when asked for', async () => {
    const world = await table();
    expect(within(panel()).queryByRole('combobox', { name: 'Buscar monstruo' })).toBeNull();
    await pickCreature(/Goblin/);
    fireEvent.dragStart(chipOf('Goblin'));
    dropAt(stageBox(), cell(2, 2));
    await waitFor(() => expect(tokens(world).some((token) => token.label === 'Goblin')).toBe(true));
    expect(tokens(world).find((token) => token.label === 'Goblin')).toMatchObject({
      side: 'foe',
      category: 'small',
      monsterId: 'goblin',
    });
  });

  test('may be an ally of the group with a name of its own', async () => {
    const world = await table();
    await pickCreature(/Goblin/);
    fireEvent.input(within(panel()).getByLabelText('Nombre'), { target: { value: 'Pipo' } });
    fireEvent.change(within(panel()).getByLabelText('Bando'), { target: { value: 'party' } });
    fireEvent.dragStart(chipOf('Pipo'));
    dropAt(stageBox(), cell(2, 2));
    await waitFor(() => expect(tokens(world).some((token) => token.label === 'Pipo')).toBe(true));
    expect(tokens(world).find((token) => token.label === 'Pipo')).toMatchObject({
      side: 'party',
      monsterId: 'goblin',
      ownerId: null,
    });
  });
});

describe('a person', () => {
  test('is placed with the face picked and the name typed', async () => {
    const world = await table();
    pickPerson('Tabernera');
    fireEvent.input(within(panel()).getByLabelText('Nombre'), { target: { value: 'Odila' } });
    expect(chipOf('Odila').querySelector('img')?.getAttribute('src')).toBe(
      '/bedian/portraits/gente-tabernera.webp',
    );
    fireEvent.dragStart(chipOf('Odila'));
    dropAt(stageBox(), cell(5, 2));
    await waitFor(() => expect(tokens(world).some((token) => token.label === 'Odila')).toBe(true));
    expect(tokens(world).find((token) => token.label === 'Odila')).toMatchObject({
      side: 'neutral',
      defaultPortrait: 'gente-tabernera',
    });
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
    await pickCreature(/Dragón rojo adulto/);
    fireEvent.input(within(panel()).getByLabelText('Nombre'), { target: { value: 'Ogro' } });
    fireEvent.dragStart(chipOf('Ogro'));
    dropAt(stageBox(), cell(7, 7));
    await waitFor(() => expect(tokens(world).some((token) => token.label === 'Ogro')).toBe(true));
    expect(tokens(world).find((token) => token.label === 'Ogro')).toMatchObject({
      side: 'foe',
      category: 'huge',
      size: 3,
      x: 5,
      y: 5,
    });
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
      pickPerson('Tabernera');
      fireEvent.dragStart(chipOf('Tabernera'));
      hover(cell(5, 2));
      expect(preview()?.getAttribute('x')).toBe(String(fit.x + 5 * fit.cellPx));
      expect(preview()?.getAttribute('y')).toBe(String(fit.y + 2 * fit.cellPx));
      hover(cell(5, 2));
      hover(cell(6, 3));
      expect(preview()?.getAttribute('x')).toBe(String(fit.x + 6 * fit.cellPx));
      expect(preview()?.getAttribute('y')).toBe(String(fit.y + 3 * fit.cellPx));
    });
  });

  test('refuses a drop off the map and places nothing', async () => {
    const world = await table();
    const before = tokens(world).length;
    pickPerson('Tabernera');
    fireEvent.dragStart(chipOf('Tabernera'));
    dropAt(stageBox(), { clientX: -50, clientY: -50 });
    expect(status()).toBe('Esa ficha no cabe ahí: se sale del mapa. Elige otra casilla.');
    expect(tokens(world)).toHaveLength(before);
  });

  test('says why the server refused a cell, as with an occupied one', async () => {
    await table();
    pickPerson('Tabernera');
    fireEvent.dragStart(chipOf('Tabernera'));
    dropAt(stageBox(), cell(1, 1));
    await waitFor(() =>
      expect(status()).toBe(
        'Esa casilla ya está ocupada: elige otra, o mueve antes la ficha que la ocupa.',
      ),
    );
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

  test('a tap on the map chooses the cell, and keeps big pieces whole', async () => {
    await table();
    await pickCreature(/Dragón rojo adulto/);
    fireEvent.click(within(panel()).getByRole('button', { name: 'Colocar a Dragón rojo adulto' }));
    fireEvent.pointerDown(canvas(), {
      pointerType: 'touch',
      button: 0,
      pointerId: 1,
      ...cell(7, 7),
    });
    fireEvent.pointerUp(canvas(), { pointerType: 'touch', button: 0, pointerId: 1, ...cell(7, 7) });
    expect(placing()?.getAttribute('x')).toBe(String(fit.x + 5 * fit.cellPx));
    expect(placing()?.getAttribute('y')).toBe(String(fit.y + 5 * fit.cellPx));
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

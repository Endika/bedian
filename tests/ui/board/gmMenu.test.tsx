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
import { createFakeCompendium } from '../../fakes/fakeCompendium';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const BEN = 'e0000000-0000-4000-8000-0000000000b1';
const ORC = 'a0000000-0000-4000-8000-0000000000f1';
const MINE = 'a0000000-0000-4000-8000-0000000000a1';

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
const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };
const finger = { pointerType: 'touch', button: 0, pointerId: 1 };
const canvas = () => screen.getByRole('application');
const status = () => document.querySelector('.table-board-status')?.textContent;
const stageBox = () => document.querySelector('.table-board-stage') as HTMLElement;
const store = (world: TableWorld) =>
  (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const token = (world: TableWorld, id: string) =>
  store(world).board.tokens.find((candidate) => candidate.id === id);
const menu = () => screen.queryByRole('menu');
const items = () => within(screen.getByRole('menu')).getAllByRole('menuitem');
const names = () => items().map((item) => item.textContent);
const pick = (name: string) =>
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name }));

async function table(role: 'gm' | 'player' = 'gm', compendium = createFakeCompendium()) {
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
    compendium,
  });
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return world;
}

function rightClick(x: number, y: number) {
  const event = createEvent.contextMenu(stageBox(), cell(x, y));
  fireEvent(stageBox(), event);
  return event;
}

const openOrcMenu = async (compendium = createFakeCompendium()) => {
  const world = await table('gm', compendium);
  rightClick(4, 4);
  await screen.findByRole('menu', { name: 'Ficha de Orco' });
  return world;
};

describe('opening the menu of a token', () => {
  test('a right click on a token opens it by the token, chooses the token and keeps the browser menu away', async () => {
    await table();
    const event = rightClick(4, 4);
    expect(event.defaultPrevented).toBe(true);
    expect(await screen.findByRole('menu', { name: 'Ficha de Orco' })).toBeTruthy();
    expect(document.querySelector('.piece-selected')).toBeTruthy();
    expect(names()).toStrictEqual([
      'Ver ficha',
      'Dar PG',
      'Barras',
      'Condiciones',
      'Color del borde',
      'Ocultar a los jugadores',
      'Cambiar bando',
      'Renombrar',
      'Disfrazar',
      'Hacer copias',
      'Quitar',
    ]);
  });

  test('puts the focus on the first entry', async () => {
    await openOrcMenu();
    expect(document.activeElement).toBe(items()[0]);
  });

  test('a right click on bare ground leaves the browser its own menu', async () => {
    await table();
    const event = rightClick(7, 0);
    expect(event.defaultPrevented).toBe(false);
    expect(menu()).toBeNull();
  });

  test('a player gets the sheet and nothing the game master has', async () => {
    await table('player');
    const event = rightClick(4, 4);
    expect(event.defaultPrevented).toBe(true);
    expect(await screen.findByRole('menu', { name: 'Ficha de Orco' })).toBeTruthy();
    expect(names()).toStrictEqual(['Ver ficha']);
    expect(document.querySelector('.piece-selected')).toBeNull();
  });

  test('a player on bare ground keeps the browser menu', async () => {
    await table('player');
    const event = rightClick(7, 0);
    expect(event.defaultPrevented).toBe(false);
    expect(menu()).toBeNull();
  });

  test('M opens it for the chosen token', async () => {
    await table();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(4, 4) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(4, 4) });
    fireEvent.keyDown(canvas(), { key: 'm' });
    expect(await screen.findByRole('menu', { name: 'Ficha de Orco' })).toBeTruthy();
  });

  test('M with no token chosen, or with Control, opens nothing', async () => {
    await table();
    fireEvent.keyDown(canvas(), { key: 'm' });
    expect(menu()).toBeNull();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(4, 4) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(4, 4) });
    fireEvent.keyDown(canvas(), { key: 'm', ctrlKey: true });
    expect(menu()).toBeNull();
  });

  test('M opens the sheet of the token of a player, and nothing when they have none chosen', async () => {
    await table('player');
    fireEvent.keyDown(canvas(), { key: 'm' });
    expect(menu()).toBeNull();
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    fireEvent.keyDown(canvas(), { key: 'm', ctrlKey: true });
    expect(menu()).toBeNull();
    fireEvent.keyDown(canvas(), { key: 'm' });
    expect(names()).toStrictEqual(['Ver ficha', 'Barras', 'Color del borde']);
  });

  test('a token of the party has no hiding and has who carries it', async () => {
    await table();
    rightClick(1, 1);
    await screen.findByRole('menu', { name: 'Ficha de Aldara' });
    expect(names()).toStrictEqual([
      'Ver ficha',
      'Dar PG',
      'Barras',
      'Condiciones',
      'Color del borde',
      'Cambiar bando',
      'Renombrar',
      'Asignar quién la lleva',
      'Hacer copias',
      'Quitar',
    ]);
  });
});

describe('moving about the menu', () => {
  test('the arrows go down and up and round', async () => {
    await openOrcMenu();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items()[1]);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowUp' });
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items().at(-1));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items()[0]);
  });

  test('Home and End go to the ends', async () => {
    await openOrcMenu();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'End' });
    expect(document.activeElement).toBe(items().at(-1));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Home' });
    expect(document.activeElement).toBe(items()[0]);
  });

  test('other keys are left alone', async () => {
    await openOrcMenu();
    const event = createEvent.keyDown(screen.getByRole('menu'), { key: 'x' });
    fireEvent(screen.getByRole('menu'), event);
    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(items()[0]);
  });

  test('Escape closes it and gives the keys back to the map', async () => {
    await openOrcMenu();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(canvas());
  });

  test('Escape in a step goes back to the first one, and again closes', async () => {
    await openOrcMenu();
    pick('Cambiar bando');
    expect(names()).toStrictEqual(['Del grupo', 'Neutral', 'Escenario']);
    expect(document.activeElement).toBe(items()[0]);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(names()).toContain('Cambiar bando');
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(menu()).toBeNull();
  });

  test('a press elsewhere closes it, and one inside does not', async () => {
    await openOrcMenu();
    fireEvent.pointerDown(screen.getByRole('menu'));
    expect(menu()).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(menu()).toBeNull();
  });
});

describe('what the menu does', () => {
  test('hides a token from the players, and then shows it', async () => {
    const world = await openOrcMenu();
    pick('Ocultar a los jugadores');
    await waitFor(() => expect(token(world, ORC)?.hidden).toBe(true));
    await waitFor(() => expect(status()).toBe('La ficha «Orco» queda oculta a los jugadores.'));
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(canvas());
    fireEvent.keyDown(canvas(), { key: 'm' });
    await screen.findByRole('menu');
    pick('Mostrar a los jugadores');
    await waitFor(() => expect(token(world, ORC)?.hidden).toBe(false));
  });

  test('changes the side', async () => {
    const world = await openOrcMenu();
    pick('Cambiar bando');
    pick('Neutral');
    await waitFor(() => expect(token(world, ORC)?.side).toBe('neutral'));
    expect(status()).toBe('La ficha «Orco» cambia de bando: ahora es neutral.');
  });

  test('a hidden token that joins the party is shown at once', async () => {
    const world = await openOrcMenu();
    pick('Ocultar a los jugadores');
    await waitFor(() => expect(token(world, ORC)?.hidden).toBe(true));
    fireEvent.keyDown(canvas(), { key: 'm' });
    await screen.findByRole('menu');
    pick('Cambiar bando');
    pick('Del grupo');
    await waitFor(() => expect(token(world, ORC)?.side).toBe('party'));
    expect(token(world, ORC)?.hidden).toBe(false);
  });

  test('renames in place, with a field and not a window', async () => {
    const world = await openOrcMenu();
    pick('Renombrar');
    expect(screen.queryByRole('dialog')).toBeNull();
    const field = screen.getByRole('textbox', { name: 'Nombre nuevo' }) as HTMLInputElement;
    expect(field.value).toBe('Orco');
    expect(document.activeElement).toBe(field);
    expect(field.maxLength).toBe(40);
    fireEvent.input(field, { target: { value: ' Gran Orco ' } });
    fireEvent.submit(field.closest('form') as HTMLFormElement);
    await waitFor(() => expect(token(world, ORC)?.label).toBe('Gran Orco'));
    expect(status()).toBe('La ficha «Orco» ahora se llama «Gran Orco».');
    expect(menu()).toBeNull();
  });

  test('a name left empty or unchanged asks nothing and closes', async () => {
    const world = await openOrcMenu();
    const version = store(world).board.version;
    pick('Renombrar');
    const field = screen.getByRole('textbox', { name: 'Nombre nuevo' });
    fireEvent.input(field, { target: { value: '   ' } });
    fireEvent.submit(field.closest('form') as HTMLFormElement);
    expect(screen.queryByRole('textbox', { name: 'Nombre nuevo' })).toBeNull();
    expect(token(world, ORC)?.label).toBe('Orco');
    expect(store(world).board.version).toBe(version);
    expect(document.activeElement).toBe(canvas());
  });

  test('Escape in the field goes back to the entries', async () => {
    await openOrcMenu();
    pick('Renombrar');
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Nombre nuevo' }), { key: 'Escape' });
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(names()).toContain('Renombrar');
  });

  test('the arrows in the field are left to the field', async () => {
    await openOrcMenu();
    pick('Renombrar');
    const event = createEvent.keyDown(screen.getByRole('textbox', { name: 'Nombre nuevo' }), {
      key: 'ArrowDown',
    });
    fireEvent(screen.getByRole('textbox', { name: 'Nombre nuevo' }), event);
    expect(event.defaultPrevented).toBe(false);
  });

  test('takes a token away', async () => {
    const world = await openOrcMenu();
    pick('Quitar');
    await waitFor(() => expect(token(world, ORC)).toBeUndefined());
    expect(status()).toBe('La ficha «Orco» sale del tablero.');
    expect(document.querySelector('.piece-selected')).toBeNull();
  });

  test('makes copies of a token, marks them for the game master and takes them away at once', async () => {
    const world = await openOrcMenu();
    pick('Hacer copias');
    expect(names()).toStrictEqual(['1 copia', '2 copias', '3 copias', '4 copias']);
    pick('2 copias');
    await waitFor(() => expect(store(world).board.tokens.filter((t) => t.copyOf)).toHaveLength(2));
    expect(status()).toBe('«Orco» tiene 2 copias a su lado: solo tú sabes cuál es la real.');
    await waitFor(() => expect(document.querySelectorAll('.piece-secret')).toHaveLength(2));
    const copy = store(world).board.tokens.find((t) => t.copyOf) as { x: number; y: number };
    rightClick(copy.x, copy.y);
    await screen.findByRole('menu', { name: 'Ficha de Orco' });
    expect(names()).toStrictEqual(['Ver ficha', 'Quitar copias', 'Quitar']);
    pick('Quitar copias');
    await waitFor(() => expect(store(world).board.tokens.filter((t) => t.copyOf)).toHaveLength(0));
    expect(status()).toBe('Las copias de «Orco» se desvanecen.');
    expect(token(world, ORC)).toBeDefined();
  });

  test('the original of copies is only copied again, has its copies taken away, or goes with them', async () => {
    const world = await openOrcMenu();
    pick('Hacer copias');
    pick('1 copia');
    await waitFor(() => expect(store(world).board.tokens.some((t) => t.copyOf)).toBe(true));
    fireEvent.keyDown(canvas(), { key: 'Escape' });
    rightClick(4, 4);
    await screen.findByRole('menu', { name: 'Ficha de Orco' });
    expect(names()).toStrictEqual(['Ver ficha', 'Hacer más copias', 'Quitar copias', 'Quitar']);
    pick('Quitar');
    await waitFor(() => expect(token(world, ORC)).toBeUndefined());
    expect(store(world).board.tokens.some((t) => t.copyOf)).toBe(false);
  });

  test('says there is no room for the copies', async () => {
    const world = await openOrcMenu();
    vi.spyOn(world.gateway, 'copy').mockResolvedValue({ ok: false, error: 'no_room_for_copies' });
    pick('Hacer copias');
    pick('1 copia');
    await waitFor(() => expect(status()).toContain('No hay sitio alrededor de la ficha'));
  });

  test('disguises a token with a side and a name, marks it for the game master and uncovers it', async () => {
    const world = await openOrcMenu();
    pick('Disfrazar');
    expect(names()).toStrictEqual(['Que parezca hostil', 'Que parezca neutral']);
    pick('Que parezca neutral');
    const field = screen.getByRole('textbox', { name: 'Nombre que verá el grupo' });
    expect((field as HTMLInputElement).value).toBe('');
    fireEvent.input(field, { target: { value: 'La posadera' } });
    fireEvent.submit(field.closest('form') as HTMLFormElement);
    await waitFor(() =>
      expect(token(world, ORC)?.cover).toStrictEqual({
        label: 'La posadera',
        side: 'neutral',
        portrait: null,
      }),
    );
    expect(status()).toContain('se muestra al grupo como «La posadera»');
    expect(token(world, ORC)?.label).toBe('Orco');
    await waitFor(() =>
      expect(document.querySelector('.piece-secret[data-kind="disguise"]')).toBeTruthy(),
    );
    fireEvent.keyDown(canvas(), { key: 'Escape' });
    rightClick(4, 4);
    await screen.findByRole('menu', { name: 'Ficha de Orco' });
    expect(names()).toStrictEqual([
      'Ver ficha',
      'Dar PG',
      'Barras',
      'Condiciones',
      'Color del borde',
      'Ocultar a los jugadores',
      'Cambiar disfraz',
      'Revelar',
      'Quitar',
    ]);
    pick('Revelar');
    await waitFor(() => expect(token(world, ORC)?.cover).toBeNull());
    expect(status()).toBe('La ficha «Orco» deja ver quién es.');
  });

  describe('the picture of a disguise', () => {
    const form = () => within(screen.getByRole('form', { name: 'Disfrazar la ficha de Orco' }));
    const nameField = () => form().getByRole('textbox') as HTMLInputElement;
    const picture = (name: string) => form().getByRole('radio', { name }) as HTMLInputElement;
    const show = (group: string) =>
      fireEvent.change(form().getByLabelText('Imágenes de'), { target: { value: group } });
    const save = () => fireEvent.click(form().getByRole('button', { name: 'Guardar' }));
    const openForm = async (compendium = createFakeCompendium()) => {
      const world = await openOrcMenu(compendium);
      pick('Disfrazar');
      pick('Que parezca neutral');
      return world;
    };

    test('starts at the name, with people to pick from and none picked', async () => {
      await openForm();
      expect(document.activeElement).toBe(nameField());
      expect(picture('Solo la inicial').checked).toBe(true);
      expect(form().getAllByRole('radio')).toHaveLength(25);
      expect(form().getByAltText('Tabernera').getAttribute('src')).toBe(
        '/bedian/portraits/gente-tabernera.webp',
      );
    });

    test('is what the group sees, with the name that was typed', async () => {
      const world = await openForm();
      fireEvent.click(picture('Tabernera'));
      fireEvent.input(nameField(), { target: { value: 'Doña Inés' } });
      save();
      await waitFor(() =>
        expect(token(world, ORC)?.cover).toStrictEqual({
          label: 'Doña Inés',
          side: 'neutral',
          portrait: 'gente-tabernera',
        }),
      );
    });

    test('gives its name to a disguise that was given none, until it is taken off', async () => {
      const world = await openForm();
      fireEvent.click(picture('Tabernera'));
      expect(nameField().placeholder).toBe('Tabernera');
      fireEvent.click(picture('Solo la inicial'));
      expect(nameField().placeholder).toBe('');
      fireEvent.click(picture('Herrera'));
      save();
      await waitFor(() =>
        expect(token(world, ORC)?.cover).toMatchObject({
          label: 'Herrera',
          portrait: 'gente-herrera',
        }),
      );
    });

    test('may be of a creature or of an adventurer, and the one picked is kept from group to group', async () => {
      const world = await openForm();
      show('creatures');
      fireEvent.click(await form().findByRole('radio', { name: 'Bandido' }));
      expect(form().getAllByRole('radio')).toHaveLength(2);
      show('adventurers');
      expect(form().getAllByRole('radio')).toHaveLength(109);
      expect(picture('Solo la inicial').checked).toBe(false);
      save();
      await waitFor(() =>
        expect(token(world, ORC)?.cover).toMatchObject({
          label: 'Bandido',
          portrait: 'creature:bandit',
        }),
      );
    });

    test('says that the creatures are on their way, or that they cannot be read, and tries again', async () => {
      const compendium = createFakeCompendium();
      compendium.failNext('monsters');
      await openForm(compendium);
      expect(form().queryByText('Buscando criaturas…')).toBeNull();
      show('creatures');
      expect(await form().findByRole('alert')).toBeTruthy();
      fireEvent.click(form().getByRole('button', { name: 'Reintentar' }));
      expect(form().getByText('Buscando criaturas…')).toBeTruthy();
      expect(await form().findByRole('radio', { name: 'Bandido' })).toBeTruthy();
      expect(form().queryByText('Buscando criaturas…')).toBeNull();
      expect(form().queryByRole('alert')).toBeNull();
    });

    test('starts from the disguise it wears when it is changed', async () => {
      const world = await openForm();
      show('adventurers');
      fireEvent.click(picture('Elfo, femenino, de magia'));
      fireEvent.input(nameField(), { target: { value: 'Lía' } });
      save();
      await waitFor(() => expect(token(world, ORC)?.cover).toBeTruthy());
      rightClick(4, 4);
      await screen.findByRole('menu', { name: 'Ficha de Orco' });
      pick('Cambiar disfraz');
      pick('Que parezca hostil');
      expect(nameField().value).toBe('Lía');
      expect(picture('Elfo, femenino, de magia').checked).toBe(true);
      fireEvent.click(form().getByRole('button', { name: 'Cancelar' }));
      expect(names()[0]).toBe('Ver ficha');
    });
  });

  test('an empty name for the disguise changes nothing and closes the menu', async () => {
    const world = await openOrcMenu();
    pick('Disfrazar');
    pick('Que parezca neutral');
    const field = screen.getByRole('textbox', { name: 'Nombre que verá el grupo' });
    fireEvent.submit(field.closest('form') as HTMLFormElement);
    expect(menu()).toBeNull();
    expect(token(world, ORC)?.cover).toBeNull();
  });

  test('gives a token of the party to a person, or to nobody', async () => {
    const world = await table();
    rightClick(1, 1);
    await screen.findByRole('menu', { name: 'Ficha de Aldara' });
    pick('Asignar quién la lleva');
    expect(names()).toStrictEqual(['Que no la lleve nadie', 'Ben']);
    pick('Ben');
    await waitFor(() => expect(token(world, MINE)?.ownerId).toBe(BEN));
    expect(status()).toBe('La ficha «Aldara» la lleva ahora Ben.');
    fireEvent.keyDown(canvas(), { key: 'm' });
    await screen.findByRole('menu');
    pick('Asignar quién la lleva');
    pick('Que no la lleve nadie');
    await waitFor(() => expect(token(world, MINE)?.ownerId).toBeNull());
  });

  test('says why the server refused', async () => {
    const world = await openOrcMenu();
    store(world).failNextWrite('stale');
    pick('Ocultar a los jugadores');
    await waitFor(() => expect(status()).toBe('Alguien ha movido la mesa: recargando el tablero.'));
    expect(token(world, ORC)?.hidden).toBe(false);
  });

  test('is closed when the token it is of is gone', async () => {
    const world = await openOrcMenu();
    const board = store(world).board;
    await (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>)
      .as(USER)
      .remove({ boardId: A, version: board.version, tokenId: ORC });
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(menu()).toBeNull());
  });

  test('an entry that finds no menu does nothing', async () => {
    await openOrcMenu();
    const entry = items()[0] as HTMLElement;
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    fireEvent.click(entry);
    expect(status()).toBe('');
  });
});

describe('holding a token', () => {
  const press = (x: number, y: number) =>
    fireEvent.pointerDown(canvas(), { ...finger, ...cell(x, y) });

  async function holdTable(role: 'gm' | 'player' = 'gm') {
    const world = await table(role);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    return world;
  }

  test('opens its menu after half a second, and not before', async () => {
    await holdTable();
    press(4, 4);
    act(() => void vi.advanceTimersByTime(499));
    expect(menu()).toBeNull();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.getByRole('menu', { name: 'Ficha de Orco' })).toBeTruthy();
  });

  test('lets go of the token it was carrying, so the drop moves nothing', async () => {
    const world = await holdTable();
    press(4, 4);
    act(() => void vi.advanceTimersByTime(500));
    const version = store(world).board.version;
    fireEvent.pointerUp(canvas(), { ...finger, ...cell(6, 6) });
    expect(store(world).board.version).toBe(version);
    expect(token(world, ORC)).toMatchObject({ x: 4, y: 4 });
  });

  test('does not open when the pointer is let go first', async () => {
    await holdTable();
    press(4, 4);
    act(() => void vi.advanceTimersByTime(300));
    fireEvent.pointerUp(canvas(), { ...finger, ...cell(4, 4) });
    act(() => void vi.advanceTimersByTime(500));
    expect(menu()).toBeNull();
  });

  test('does not open when the pointer is cancelled', async () => {
    await holdTable();
    press(4, 4);
    fireEvent.pointerCancel(canvas(), { ...mouse });
    act(() => void vi.advanceTimersByTime(500));
    expect(menu()).toBeNull();
  });

  test('does not open when the pointer drifts past the slop, and does when it only wobbles', async () => {
    await holdTable();
    press(4, 4);
    fireEvent.pointerMove(canvas(), {
      ...mouse,
      clientX: cell(4, 4).clientX + 6,
      clientY: cell(4, 4).clientY,
    });
    act(() => void vi.advanceTimersByTime(500));
    expect(menu()).not.toBeNull();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    fireEvent.pointerUp(canvas(), { ...finger, ...cell(4, 4) });
    press(4, 4);
    fireEvent.pointerMove(canvas(), {
      ...mouse,
      clientX: cell(4, 4).clientX + 7,
      clientY: cell(4, 4).clientY,
    });
    act(() => void vi.advanceTimersByTime(500));
    expect(menu()).toBeNull();
  });

  test('a press on bare ground starts no hold', async () => {
    await holdTable();
    press(7, 0);
    act(() => void vi.advanceTimersByTime(500));
    expect(menu()).toBeNull();
  });

  test('a player holding their own token gets the sheet and its bars', async () => {
    await holdTable('player');
    press(1, 1);
    act(() => void vi.advanceTimersByTime(500));
    expect(names()).toStrictEqual(['Ver ficha', 'Barras', 'Color del borde']);
  });

  test('a second press starts the hold again, and leaving the page stops it', async () => {
    await holdTable();
    press(4, 4);
    act(() => void vi.advanceTimersByTime(300));
    fireEvent.pointerUp(canvas(), { ...finger, ...cell(4, 4) });
    press(4, 4);
    act(() => void vi.advanceTimersByTime(300));
    expect(menu()).toBeNull();
    act(() => void vi.advanceTimersByTime(200));
    expect(menu()).not.toBeNull();
    cleanup();
    act(() => void vi.advanceTimersByTime(1000));
  });
});

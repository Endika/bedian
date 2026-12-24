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
import type { Services } from '../../../src/application/services';
import { openMap } from '../../domain/board/moveFixtures';
import { boardToken } from '../../server/board/boardFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';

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
const store = (world: TableWorld) =>
  (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const tokens = (world: TableWorld) => store(world).board.tokens;
const panel = () => document.querySelector('.table-pieces') as HTMLElement;
const section = () => within(panel()).getByRole('region', { name: 'Ambiente' });
const chips = () =>
  [...section().querySelectorAll('.piece-chip')].map((chip) => chip.textContent as string);

async function table(ambient?: Services['ambient']) {
  const world = await tableWorld('gm', [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    ...(ambient ? { ambient } : {}),
  });
  await screen.findByRole('application');
  await within(panel()).findByRole('heading', { name: 'Ambiente' });
  return world;
}

function dropAt(target: Element, at: { clientX: number; clientY: number }) {
  const over = createEvent.dragOver(target);
  Object.assign(over, at);
  fireEvent(target, over);
  const dropped = createEvent.drop(target);
  Object.assign(dropped, at);
  fireEvent(target, dropped);
}

describe('the ambient section of the panel of pieces', () => {
  test('lists every background character of the library once it has loaded', async () => {
    await table();
    await waitFor(() => expect(chips()).toContain('Guardia de ronda'));
    expect(chips()).toHaveLength(24);
    expect(within(section()).getByRole('status').textContent).toBe('24 personajes');
  });

  test('shows the face each one will wear on the board, and none where there is none', async () => {
    await table();
    const faceOf = async (name: string) =>
      (await within(section()).findByText(name)).querySelector('img')?.getAttribute('src');
    expect(await faceOf('Juglar')).toBe('/bedian/portraits/gente-juglar.webp');
    expect(await faceOf('Zorro curioso')).toBeUndefined();
  });

  test('says it is loading, and that it could not load', async () => {
    let fail: (reason: Error) => void = () => {};
    const world = await tableWorld('gm', [{ id: A, name: 'La cripta' }]);
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
      ambient: { scripts: () => new Promise((_, reject) => (fail = reject)) },
    });
    await screen.findByRole('application');
    expect(await within(panel()).findByText('Cargando el ambiente…')).toBeTruthy();
    await act(async () => fail(new Error('x')));
    expect((await within(panel()).findByRole('alert')).textContent).toBe(
      'No se ha podido cargar el ambiente.',
    );
  });

  test('filters by category', async () => {
    await table();
    await waitFor(() => expect(chips().length).toBeGreaterThan(0));
    const categories = within(section()).getByLabelText('Categoría');
    expect(
      within(categories)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toStrictEqual(['Todas', 'Ciudad', 'Taberna', 'Camino', 'Mazmorra', 'Naturaleza', 'Templo']);
    fireEvent.change(categories, { target: { value: 'taberna' } });
    expect(chips()).toHaveLength(4);
    expect(within(section()).getByRole('status').textContent).toBe('4 personajes');
    fireEvent.change(categories, { target: { value: '' } });
    expect(chips()).toHaveLength(24);
  });

  test('searches by name, and says when nothing matches or when one does', async () => {
    await table();
    await waitFor(() => expect(chips().length).toBeGreaterThan(0));
    const search = within(section()).getByLabelText('Buscar');
    fireEvent.input(search, { target: { value: 'guardia ronda' } });
    expect(chips()).toStrictEqual(['Guardia de ronda']);
    expect(within(section()).getByRole('status').textContent).toBe('1 personaje');
    fireEvent.input(search, { target: { value: 'dragón de oro' } });
    expect(chips()).toStrictEqual([]);
    expect(within(section()).getByRole('status').textContent).toBe('Ningún personaje coincide.');
  });

  test('places a character from the keyboard with its script, on the ambient side', async () => {
    const world = await table();
    await waitFor(() => expect(chips()).toContain('Guardia de ronda'));
    fireEvent.click(within(section()).getByRole('button', { name: 'Colocar a Guardia de ronda' }));
    fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowRight' });
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('application'), { key: 'Enter' });
    });
    await waitFor(() =>
      expect(tokens(world).some((token) => token.label === 'Guardia de ronda')).toBe(true),
    );
    expect(tokens(world).find((token) => token.label === 'Guardia de ronda')).toMatchObject({
      side: 'ambient',
      category: 'medium',
      ownerId: null,
      ambientScript: 'guardia-de-ronda',
    });
  });

  test('places a character dragged onto the map', async () => {
    const world = await table();
    await waitFor(() => expect(chips()).toContain('Guardia de ronda'));
    const chip = [...section().querySelectorAll('.piece-chip')].find(
      (element) => element.textContent === 'Guardia de ronda',
    ) as Element;
    fireEvent.dragStart(chip);
    dropAt(document.querySelector('.table-board-stage') as Element, cell(5, 2));
    await waitFor(() =>
      expect(tokens(world).find((token) => token.label === 'Guardia de ronda')).toMatchObject({
        x: 5,
        y: 2,
        ambientScript: 'guardia-de-ronda',
      }),
    );
  });

  test('marks the characters that carry a script on the map, for the game master', async () => {
    const world = await table();
    expect(document.querySelectorAll('.piece-scripted')).toHaveLength(0);
    await waitFor(() => expect(chips()).toContain('Guardia de ronda'));
    fireEvent.click(within(section()).getByRole('button', { name: 'Colocar a Guardia de ronda' }));
    fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowRight' });
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('application'), { key: 'Enter' });
    });
    await waitFor(() => expect(document.querySelectorAll('.piece-scripted')).toHaveLength(1));
    expect(tokens(world).filter((token) => token.ambientScript !== null)).toHaveLength(1);
  });

  test('does not mark them for a player, who still sees the character', async () => {
    const world = await tableWorld('player', [
      { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
    ]);
    store(world).board.tokens.push(
      boardToken({
        id: 'a0000000-0000-4000-8000-0000000000c1',
        side: 'ambient',
        ownerId: null,
        x: 6,
        y: 6,
        label: 'Guardia de ronda',
        ambientScript: 'guardia-de-ronda',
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
    expect(document.querySelectorAll('.piece-scripted')).toHaveLength(0);
  });
});

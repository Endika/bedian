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
import type { TokenBar } from '../../../src/domain/board/tokenBars';
import { openMap } from '../../domain/board/moveFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ALDARA = 'a0000000-0000-4000-8000-0000000000a1';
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
  vi.restoreAllMocks();
});

const fit = fitView({ width: 8, height: 8 }, { width: 800, height: 600 }, NO_INSET);
const cell = (x: number, y: number) => ({
  clientX: fit.x + (x + 0.5) * fit.cellPx,
  clientY: fit.y + (y + 0.5) * fit.cellPx,
});
const stageBox = () => document.querySelector('.table-board-stage') as HTMLElement;
const store = (world: TableWorld) =>
  (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const tokenOf = (world: TableWorld, id: string) => {
  const found = store(world).board.tokens.find((token) => token.id === id);
  if (!found) throw new Error(id);
  return found;
};
const status = () => document.querySelector('.table-board-status')?.textContent;
const drawn = () => [...document.querySelectorAll('.piece-bar')] as SVGElement[];

const FUERZA: TokenBar = { name: 'Fuerza', current: 4, max: 10, extra: 5, shown: false };
const MAGIA: TokenBar = { name: 'Magia', current: 3, max: 3, extra: 0, shown: true };

async function table(role: 'gm' | 'player', tweak?: (world: TableWorld) => void) {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  tweak?.(world);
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

const openMenuAt = async (x: number, y: number, name: string) => {
  fireEvent(stageBox(), createEvent.contextMenu(stageBox(), cell(x, y)));
  await screen.findByRole('menu', { name });
};
const pick = (name: string) =>
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name }));
const typeInto = (label: string, value: string) =>
  fireEvent.input(screen.getByLabelText(label), { target: { value } });

describe('the bars drawn on the board', () => {
  test('the game master sees every bar, with its numbers, its colour and its extra', async () => {
    await table('gm', (world) => {
      Object.assign(tokenOf(world, ORC), { bars: [FUERZA, null, MAGIA] });
    });
    await waitFor(() => expect(drawn()).toHaveLength(2));
    expect(drawn().map((bar) => bar.getAttribute('data-place'))).toStrictEqual(['0', '2']);
    expect(drawn().map((bar) => bar.textContent)).toStrictEqual(['9/10 (+5)', '3/3']);
    expect(drawn()[0]?.querySelector('.piece-bar-fill')?.getAttribute('fill')).toBe('#c93c3c');
    expect(drawn()[1]?.querySelector('.piece-bar-fill')?.getAttribute('fill')).toBe('#3b78d4');
    expect(drawn()[0]?.querySelector('.piece-bar-numbers')?.getAttribute('fill')).toBe('#ffffff');
    expect(drawn()[0]?.querySelector('.piece-bar-extra')).toBeTruthy();
    expect(drawn()[1]?.querySelector('.piece-bar-extra')).toBeNull();
  });

  test('are in the summary of the board in words', async () => {
    await table('gm', (world) => {
      Object.assign(tokenOf(world, ORC), { bars: [FUERZA, null, MAGIA] });
    });
    await waitFor(() => expect(drawn()).toHaveLength(2));
    expect(document.querySelector('[id^="board-summary"]')?.textContent).toContain(
      'Barras: Orco: Fuerza 9/10 (+5), Magia 3/3.',
    );
  });

  test('a player reads only the bars shown to the table, and the whole of those of their own token', async () => {
    await table('player', (world) => {
      Object.assign(tokenOf(world, ORC), { bars: [FUERZA, null, MAGIA] });
      Object.assign(tokenOf(world, ALDARA), { bars: [FUERZA, null, null] });
    });
    await waitFor(() => expect(drawn()).toHaveLength(2));
    const text = document.querySelector('.table-board')?.textContent ?? '';
    expect(text).toContain('3/3');
    expect(text).toContain('9/10 (+5)');
    expect(drawn().map((bar) => bar.textContent)).toStrictEqual(['9/10 (+5)', '3/3']);
  });

  test('none are drawn for a token without bars', async () => {
    await table('gm');
    expect(drawn()).toHaveLength(0);
  });
});

describe('the bars in the menu of the game master', () => {
  test('are written, spent, recovered and taken away, each saying so', async () => {
    const world = await table('gm');
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Barras');
    pick('Añadir la barra 1');
    typeInto('Nombre de la barra 1', 'Fuerza');
    typeInto('Valor actual (si lo dejas vacío, el máximo)', '4');
    typeInto('Máximo', '10');
    typeInto('Extra por encima del máximo', '5');
    fireEvent.click(screen.getByLabelText('La ven todos'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(tokenOf(world, ORC).bars[0]).toStrictEqual({ ...FUERZA, shown: true }),
    );
    expect(status()).toBe('«Fuerza» de «Orco» queda en 9/10 (+5).');
    await waitFor(() => expect(drawn()[0]?.textContent).toBe('9/10 (+5)'));

    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Barras');
    pick('Fuerza: 9/10 (+5)');
    pick('Gastar');
    typeInto('Cuánto se gasta', '7');
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() =>
      expect(tokenOf(world, ORC).bars[0]).toMatchObject({ current: 2, extra: 0 }),
    );
    expect(status()).toBe('«Fuerza» de «Orco» queda en 2/10.');

    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Barras');
    pick('Fuerza: 2/10');
    pick('Recuperar');
    typeInto('Cuánto se recupera', '100');
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => expect(tokenOf(world, ORC).bars[0]).toMatchObject({ current: 10 }));

    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Barras');
    pick('Fuerza: 10/10');
    pick('Quitar la barra');
    await waitFor(() => expect(tokenOf(world, ORC).bars).toStrictEqual([null, null, null]));
    expect(status()).toBe('«Fuerza» ya no es una barra de «Orco».');
    await waitFor(() => expect(drawn()).toHaveLength(0));
  });

  test('ask again, saying why, when what is typed makes no sense', async () => {
    const world = await table('gm');
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Barras');
    pick('Añadir la barra 2');
    typeInto('Máximo', '10');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect((await screen.findByText(/^Ponle un nombre/)).textContent).toBe(
      'Ponle un nombre de 1 a 20 letras.',
    );
    typeInto('Nombre de la barra 2', 'Rabia');
    typeInto('Máximo', '0');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect((await screen.findByText(/^Escribe un máximo/)).textContent).toContain('de 1 a 9999');
    expect(tokenOf(world, ORC).bars).toStrictEqual([null, null, null]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  });

  test('a second Guardar while the first is on its way changes nothing more', async () => {
    const world = await table('gm');
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Barras');
    pick('Añadir la barra 1');
    typeInto('Nombre de la barra 1', 'Rabia');
    typeInto('Máximo', '6');
    const save = screen.getByRole('button', { name: 'Guardar' });
    const setBars = vi.spyOn(world.gateway, 'setBars');
    await act(async () => {
      fireEvent.click(save);
      fireEvent.click(save);
    });
    await waitFor(() => expect(tokenOf(world, ORC).bars[0]).toMatchObject({ name: 'Rabia' }));
    expect(setBars).toHaveBeenCalledTimes(1);
  });

  test('a change that changes nothing just closes the menu', async () => {
    const world = await table('gm', (made) => {
      Object.assign(tokenOf(made, ORC), { bars: [MAGIA, null, null] });
    });
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Barras');
    pick('Magia: 3/3');
    pick('Recuperar');
    typeInto('Cuánto se recupera', '3');
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(tokenOf(world, ORC).bars[0]).toStrictEqual(MAGIA);
  });
});

describe('the bars in the menu of a player', () => {
  test('a player writes the bars of their own token', async () => {
    const world = await table('player');
    await openMenuAt(1, 1, 'Ficha de Aldara');
    pick('Barras');
    pick('Añadir la barra 3');
    typeInto('Nombre de la barra 3', 'Ki');
    typeInto('Máximo', '4');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(tokenOf(world, ALDARA).bars[2]).toStrictEqual({
        name: 'Ki',
        current: 4,
        max: 4,
        extra: 0,
        shown: false,
      }),
    );
    expect(status()).toBe('«Ki» de «Aldara» queda en 4/4.');
  });

  test('has no bars in the menu of a token that is not theirs', async () => {
    await table('player');
    fireEvent(stageBox(), createEvent.contextMenu(stageBox(), cell(4, 4)));
    expect(screen.queryByRole('menuitem', { name: 'Barras' })).toBeNull();
  });
});

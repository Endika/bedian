import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import { emptyFog, isExplored, paintFogCells } from '../../../src/domain/board/fog/FogMemory';
import { openMap } from '../../domain/board/moveFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { openMapTools } from './mapTools';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';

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
const key = (name: string) => fireEvent.keyDown(canvas(), { key: name });
const tool = (name: RegExp | string) => screen.getByRole('button', { name });
const store = (world: TableWorld) =>
  (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const explored = (world: TableWorld) =>
  Array.from({ length: 64 }, (_, index) => index).filter((index) =>
    isExplored(store(world).fog, index),
  );

async function table(role: 'gm' | 'player' = 'gm', fog = true) {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog } },
  ]);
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

/** The brush on, in reveal mode and at one cell wide. */
function brush(mode: RegExp | string = 'Revelar', size = 'Pincel de 1 por 1') {
  fireEvent.click(tool('Niebla'));
  fireEvent.click(tool(mode));
  fireEvent.click(tool(size));
}

function stroke(from: [number, number], to: [number, number]) {
  fireEvent.pointerDown(canvas(), { ...mouse, ...cell(...from) });
  fireEvent.pointerMove(canvas(), { ...mouse, ...cell(...to) });
  fireEvent.pointerUp(canvas(), { ...mouse, ...cell(...to) });
}

describe('the fog brush at the table', () => {
  test('is a tool of the game master, and a player has none', async () => {
    await table('player');
    expect(screen.queryByRole('button', { name: 'Niebla' })).toBeNull();
  });

  test('opens a panel with the two modes, the sizes and what it does, and closes with the tool or Cerrar', async () => {
    await table();
    const niebla = tool('Niebla');
    expect(niebla.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('.table-fog-bar')).toBeNull();
    fireEvent.click(niebla);
    expect(niebla.getAttribute('aria-pressed')).toBe('true');
    expect(tool('Tapar').getAttribute('aria-pressed')).toBe('true');
    expect(tool('Revelar').getAttribute('aria-pressed')).toBe('false');
    expect(tool('Pincel de 3 por 3').getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('.table-fog-hint')).toBeNull();
    expect(tool('Ayuda').getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(tool('Ayuda'));
    expect(tool('Ayuda').getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.table-fog-hint')?.textContent).toContain(
      'sin enemigos ni trampas',
    );
    fireEvent.click(tool('Ayuda'));
    expect(document.querySelector('.table-fog-hint')).toBeNull();
    expect(status()).toContain('Pincel de niebla');
    fireEvent.click(tool('Cerrar'));
    expect(document.querySelector('.table-fog-bar')).toBeNull();
    expect(status()).toBe('Pincel de niebla apagado.');
    fireEvent.click(niebla);
    fireEvent.click(niebla);
    expect(document.querySelector('.table-fog-bar')).toBeNull();
  });

  test('choosing a mode or a size is said and shown', async () => {
    await table();
    fireEvent.click(tool('Niebla'));
    fireEvent.click(tool('Revelar'));
    expect(tool('Revelar').getAttribute('aria-pressed')).toBe('true');
    expect(tool('Tapar').getAttribute('aria-pressed')).toBe('false');
    expect(status()).toBe('Revelar: las casillas pasan a explorarse.');
    fireEvent.click(tool('Tapar'));
    expect(status()).toBe('Tapar: las casillas vuelven a ser desconocidas.');
    fireEvent.click(tool('Pincel de 5 por 5'));
    expect(tool('Pincel de 5 por 5').getAttribute('aria-pressed')).toBe('true');
    expect(tool('Pincel de 3 por 3').getAttribute('aria-pressed')).toBe('false');
  });

  test('a board with no fog has nothing to brush and says so', async () => {
    await table('gm', false);
    expect(tool('Niebla').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(tool('Niebla'));
    expect(document.querySelector('.table-fog-bar')).toBeNull();
    expect(status()).toBe('Este tablero no tiene niebla: no hay nada que tapar ni que revelar.');
  });

  test('a stroke reveals the cells it drags over, sent once when the pointer is lifted', async () => {
    const world = await table();
    const fog = vi.spyOn(world.gateway, 'fog');
    brush();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(5, 5) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(7, 5) });
    expect(document.querySelectorAll('.piece-fog-marked')).toHaveLength(3);
    expect(fog).not.toHaveBeenCalled();
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(7, 5) });
    await waitFor(() => expect(status()).toBe('Reveladas 3 casillas al grupo.'));
    expect(fog).toHaveBeenCalledTimes(1);
    expect(explored(world)).toStrictEqual([45, 46, 47]);
    expect(document.querySelectorAll('.piece-fog-marked')).toHaveLength(0);
  });

  test('a fast drag leaves no gap, and a brush of three covers a square', async () => {
    const world = await table();
    brush('Revelar', 'Pincel de 3 por 3');
    stroke([1, 6], [6, 6]);
    await waitFor(() => expect(status()).toContain('Reveladas'));
    expect(explored(world)).toHaveLength(24);
    expect(isExplored(store(world).fog, 6 * 8 + 3)).toBe(true);
  });

  test('a tap paints one brush, and covering takes the cells back', async () => {
    const world = await table();
    store(world).fog = paintFogCells(emptyFog(8, 8), [18, 19, 20], true);
    brush('Tapar');
    stroke([3, 2], [3, 2]);
    await waitFor(() => expect(status()).toBe('Tapada 1 casilla para el grupo.'));
    expect(explored(world)).toStrictEqual([18, 20]);
  });

  test('a stroke painted past the edge of the map keeps to the map', async () => {
    const world = await table();
    brush('Revelar', 'Pincel de 3 por 3');
    stroke([0, 0], [0, 0]);
    await waitFor(() => expect(status()).toBe('Reveladas 4 casillas al grupo.'));
    expect(explored(world)).toStrictEqual([0, 1, 8, 9]);
  });

  test('the cells under the brush are boxed where the pointer is, and not on a touch', async () => {
    await table();
    brush('Revelar', 'Pincel de 3 por 3');
    const stage = document.querySelector('.table-board-stage') as HTMLElement;
    fireEvent.pointerMove(stage, { pointerType: 'mouse', ...cell(4, 4) });
    expect(document.querySelectorAll('.piece-fog-under')).toHaveLength(9);
    fireEvent.pointerMove(stage, { pointerType: 'mouse', ...cell(4, 4) });
    expect(document.querySelectorAll('.piece-fog-under')).toHaveLength(9);
    fireEvent.pointerLeave(stage);
    expect(document.querySelectorAll('.piece-fog-under')).toHaveLength(0);
    fireEvent.pointerMove(stage, { pointerType: 'touch', ...cell(4, 4) });
    expect(document.querySelectorAll('.piece-fog-under')).toHaveLength(0);
  });

  test('the pointer leaving the board in the middle of a stroke keeps the stroke', async () => {
    const world = await table();
    brush();
    const stage = document.querySelector('.table-board-stage') as HTMLElement;
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(2, 2) });
    fireEvent.pointerLeave(stage);
    expect(document.querySelectorAll('.piece-fog-under')).toHaveLength(1);
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(2, 2) });
    await waitFor(() => expect(status()).toBe('Revelada 1 casilla al grupo.'));
    expect(explored(world)).toStrictEqual([18]);
  });

  test('with the brush off, nothing is boxed and a press does not paint', async () => {
    const world = await table();
    const stage = document.querySelector('.table-board-stage') as HTMLElement;
    fireEvent.pointerMove(stage, { pointerType: 'mouse', ...cell(4, 4) });
    expect(document.querySelectorAll('.piece-fog-under')).toHaveLength(0);
    stroke([5, 5], [5, 5]);
    expect(explored(world)).toStrictEqual([]);
  });

  test('a second finger cancels the stroke', async () => {
    const world = await table();
    brush();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(5, 5) });
    expect(document.querySelectorAll('.piece-fog-marked')).toHaveLength(1);
    fireEvent.pointerDown(canvas(), { ...mouse, pointerId: 2, ...cell(2, 2) });
    expect(document.querySelectorAll('.piece-fog-marked')).toHaveLength(0);
    expect(explored(world)).toStrictEqual([]);
  });

  test('the server refusing says why, paints nothing and keeps the marks to apply again', async () => {
    const world = await table();
    brush();
    store(world).failNextWrite('unavailable');
    stroke([5, 5], [6, 5]);
    await waitFor(() => expect(status()).toContain('dragón'));
    expect(explored(world)).toStrictEqual([]);
    expect(document.querySelectorAll('.piece-fog-marked')).toHaveLength(2);
    fireEvent.click(tool('Aplicar'));
    await waitFor(() => expect(status()).toBe('Reveladas 2 casillas al grupo.'));
    expect(explored(world)).toStrictEqual([45, 46]);
    expect(document.querySelectorAll('.piece-fog-marked')).toHaveLength(0);
  });

  test('a new stroke adds to the marks a refused one left', async () => {
    const world = await table();
    brush();
    store(world).failNextWrite('unavailable');
    stroke([5, 5], [5, 5]);
    await waitFor(() => expect(status()).toContain('dragón'));
    stroke([1, 1], [1, 1]);
    await waitFor(() => expect(status()).toBe('Reveladas 2 casillas al grupo.'));
    expect(explored(world)).toStrictEqual([9, 45]);
  });

  test('an old function that does not know the route says the table cannot paint fog yet', async () => {
    const world = await table();
    vi.spyOn(world.gateway, 'fog').mockResolvedValue({ ok: false, error: 'not_found' });
    brush();
    stroke([5, 5], [5, 5]);
    await waitFor(() =>
      expect(status()).toBe(
        'La mesa aún no sabe pintar niebla: recarga la página dentro de unos minutos.',
      ),
    );
  });
});

describe('the fog brush while a stroke is on its way', () => {
  test('a second press or Enter is left alone until the first answer comes', async () => {
    const world = await table();
    let answer: (value: { ok: true; value: { version: number } }) => void = () => {};
    const fog = vi
      .spyOn(world.gateway, 'fog')
      .mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    brush();
    stroke([5, 5], [5, 5]);
    await waitFor(() => expect(fog).toHaveBeenCalledTimes(1));
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(2, 2) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(2, 2) });
    key(' ');
    key('Enter');
    expect(fog).toHaveBeenCalledTimes(1);
    answer({ ok: true, value: { version: 8 } });
    await waitFor(() => expect(status()).toBe('Revelada 1 casilla al grupo.'));
  });
});

describe('the fog brush from the keyboard', () => {
  test('the arrows move the cursor, Space marks and Enter applies', async () => {
    const world = await table();
    brush('Revelar', 'Pincel de 1 por 1');
    key('ArrowRight');
    expect(status()).toMatch(/^Columna \d+, fila \d+\.$/);
    const before = status();
    key('ArrowDown');
    expect(status()).not.toBe(before);
    expect(document.querySelectorAll('.piece-fog-under')).toHaveLength(1);
    key(' ');
    expect(status()).toBe('1 casilla marcada. Intro las aplica.');
    key('ArrowRight');
    key(' ');
    expect(status()).toBe('2 casillas marcadas. Intro las aplica.');
    expect(document.querySelectorAll('.piece-fog-marked')).toHaveLength(2);
    key('Enter');
    await waitFor(() => expect(status()).toBe('Reveladas 2 casillas al grupo.'));
    expect(explored(world)).toHaveLength(2);
  });

  test('marking the same cell twice marks it once', async () => {
    await table();
    brush('Revelar', 'Pincel de 1 por 1');
    key(' ');
    key(' ');
    expect(status()).toBe('1 casilla marcada. Intro las aplica.');
  });

  test('Enter with nothing marked applies the brush where the cursor is', async () => {
    const world = await table();
    brush('Revelar', 'Pincel de 3 por 3');
    key('ArrowLeft');
    key('Enter');
    await waitFor(() => expect(status()).toMatch(/^Reveladas \d+ casillas al grupo\.$/));
    expect(explored(world).length).toBeGreaterThanOrEqual(4);
  });

  test('with no move at all the cursor starts in the middle of the board', async () => {
    const world = await table();
    brush('Revelar', 'Pincel de 1 por 1');
    key('Enter');
    await waitFor(() => expect(status()).toBe('Revelada 1 casilla al grupo.'));
    expect(explored(world)).toStrictEqual([4 * 8 + 4]);
  });

  test('the cursor does not leave the map', async () => {
    await table();
    brush('Revelar', 'Pincel de 1 por 1');
    for (let step = 0; step < 12; step++) key('ArrowUp');
    for (let step = 0; step < 12; step++) key('ArrowLeft');
    expect(status()).toBe('Columna 1, fila 1.');
    const under = document.querySelector('.piece-fog-under');
    expect(under?.getAttribute('x')).toBe(String(fit.x));
    expect(under?.getAttribute('y')).toBe(String(fit.y));
    for (let step = 0; step < 12; step++) key('ArrowDown');
    for (let step = 0; step < 12; step++) key('ArrowRight');
    expect(status()).toBe('Columna 8, fila 8.');
  });

  test('Aplicar sends the marks, and says to mark some when there are none', async () => {
    const world = await table();
    brush('Revelar', 'Pincel de 1 por 1');
    expect(tool('Aplicar').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(tool('Aplicar'));
    expect(status()).toBe(
      'No hay casillas marcadas: pinta sobre el tablero o marca alguna con Espacio.',
    );
    key(' ');
    expect(tool('Aplicar').getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(tool('Aplicar'));
    await waitFor(() => expect(status()).toBe('Revelada 1 casilla al grupo.'));
    expect(explored(world)).toHaveLength(1);
  });

  test('Escape clears the marks first and leaves the brush the second time', async () => {
    const world = await table();
    brush('Revelar', 'Pincel de 1 por 1');
    key(' ');
    key('Escape');
    expect(status()).toBe('Marcas quitadas.');
    expect(document.querySelectorAll('.piece-fog-marked')).toHaveLength(0);
    expect(document.querySelector('.table-fog-bar')).not.toBeNull();
    key('Escape');
    expect(document.querySelector('.table-fog-bar')).toBeNull();
    expect(explored(world)).toStrictEqual([]);
  });

  test("other keys are left to the table, and with the brush off the keys are the table's", async () => {
    await table();
    key(' ');
    expect(status()).toBe('');
    brush();
    key('q');
    expect(status()).not.toContain('marcada');
  });
});

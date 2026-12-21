import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import { edgeAt, withEdgeAt } from '../../../src/domain/board/doors';
import { horizontalIndex, verticalIndex } from '../../../src/domain/board/edges';
import type { Edge, GridMap } from '../../../src/domain/board/GridMap';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { openMapTools } from './mapTools';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const LIBRARY = 'e0000000-0000-4000-8000-000000000001';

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
/** A point on the grid: `x` and `y` are in cells, so (3, 2.5) is on the vertical line 3 at the middle of row 2. */
const at = (x: number, y: number) => ({
  clientX: fit.x + x * fit.cellPx,
  clientY: fit.y + y * fit.cellPx,
});
const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };
const canvas = () => screen.getByRole('application');
const status = () => document.querySelector('.table-board-status')?.textContent;
const key = (name: string, init: object = {}) =>
  fireEvent.keyDown(canvas(), { key: name, ...init });
const tool = (name: RegExp | string) => screen.getByRole('button', { name });
const maybe = (name: RegExp | string) => screen.queryByRole('button', { name });
const store = (world: TableWorld) =>
  (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const edgeOf = (world: TableWorld, axis: 'horizontal' | 'vertical', index: number) =>
  edgeAt(store(world).board.map, { axis, index });
const down = (x: number, y: number) => verticalIndex(8, x, y);
const across = (x: number, y: number) => horizontalIndex(8, x, y);
const wall: Edge = { kind: 'wall' };

type Options = {
  role?: 'gm' | 'player';
  map?: GridMap;
  sourceMapId?: string;
  maps?: ReturnType<ReturnType<typeof createFakeMapStore>['as']>;
};

async function table({ role = 'gm', map, sourceMapId, maps }: Options = {}) {
  const world = await tableWorld(role, [
    {
      id: A,
      name: 'La cripta',
      map: map ?? { ...openMap(8, 8), fog: false },
      ...(sourceMapId ? { sourceMapId } : {}),
    },
  ]);
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    ...(maps ? { maps } : {}),
  });
  await screen.findByRole('application');
  openMapTools();
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return world;
}

async function reloaded(world: TableWorld) {
  const asked = world.gateway.views.length;
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
  await waitFor(() => expect(world.gateway.views.length).toBeGreaterThan(asked));
  await act(async () => {});
}

const edit = () => fireEvent.click(tool('Editar paredes'));

function drag(from: [number, number], to: [number, number]) {
  fireEvent.pointerDown(canvas(), { ...mouse, ...at(...from) });
  fireEvent.pointerMove(canvas(), { ...mouse, ...at(...to) });
  fireEvent.pointerUp(canvas(), { ...mouse, ...at(...to) });
}

async function library(map: GridMap = { ...openMap(8, 8), fog: false }) {
  const maps = createFakeMapStore().as('ana');
  await maps.create({ id: LIBRARY, name: 'La cripta', map });
  return maps;
}

describe('the wall editor at the table', () => {
  test('is a tool of the game master, and a player has none', async () => {
    await table({ role: 'player' });
    expect(maybe('Editar paredes')).toBeNull();
  });

  test('opens a panel with the five edge tools of the map editor, the wall chosen, and closes with the tool or Cerrar', async () => {
    await table();
    const button = tool('Editar paredes');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('.table-fog-bar')).toBeNull();
    fireEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    for (const name of ['Muro', 'Puerta', 'Ventana', 'Puerta secreta', 'Goma']) {
      expect(tool(name).getAttribute('aria-pressed')).toBe(name === 'Muro' ? 'true' : 'false');
    }
    expect(maybe('Terreno')).toBeNull();
    expect(status()).toContain('Editar paredes: elige muro');
    fireEvent.click(tool('Cerrar'));
    expect(document.querySelector('.table-fog-bar')).toBeNull();
    expect(status()).toBe('Editar paredes apagado.');
    fireEvent.click(button);
    fireEvent.click(button);
    expect(document.querySelector('.table-fog-bar')).toBeNull();
  });

  test('the state of a door is asked only for the doors', async () => {
    await table();
    edit();
    expect(maybe('Cerrada')).toBeNull();
    fireEvent.click(tool('Puerta'));
    expect(tool('Cerrada').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(tool('Con llave'));
    expect(tool('Con llave').getAttribute('aria-pressed')).toBe('true');
    expect(tool('Cerrada').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(tool('Puerta secreta'));
    expect(tool('Con llave').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(tool('Ventana'));
    expect(maybe('Con llave')).toBeNull();
    fireEvent.click(tool('Goma'));
    expect(maybe('Con llave')).toBeNull();
    fireEvent.click(tool('Muro'));
    expect(maybe('Con llave')).toBeNull();
  });

  test('the explanation is one tap away', async () => {
    await table();
    edit();
    expect(document.querySelector('.table-fog-hint')).toBeNull();
    fireEvent.click(tool('Ayuda'));
    expect(tool('Ayuda').getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.table-fog-hint')?.textContent).toContain(
      'Guardar también en el mapa original',
    );
    fireEvent.click(tool('Ayuda'));
    expect(document.querySelector('.table-fog-hint')).toBeNull();
  });

  test('a drag along a line draws a run, and sends it once, when the pointer is lifted', async () => {
    const world = await table();
    const edges = vi.spyOn(world.gateway, 'edges');
    edit();
    fireEvent.pointerDown(canvas(), { ...mouse, ...at(3, 2.5) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...at(3, 5.5) });
    expect(edges).not.toHaveBeenCalled();
    expect(edgeOf(world, 'vertical', down(3, 2))).toStrictEqual({ kind: 'none' });
    fireEvent.pointerUp(canvas(), { ...mouse, ...at(3, 5.5) });
    await waitFor(() => expect(status()).toBe('Cambiados 4 tramos del tablero.'));
    expect(edges).toHaveBeenCalledTimes(1);
    for (const y of [2, 3, 4, 5]) expect(edgeOf(world, 'vertical', down(3, y))).toStrictEqual(wall);
    expect(edgeOf(world, 'vertical', down(3, 6))).toStrictEqual({ kind: 'none' });
    expect(store(world).board.version).toBe(8);
  });

  test('a tap on a line puts one edge, with the tool chosen', async () => {
    const world = await table();
    edit();
    fireEvent.click(tool('Ventana'));
    drag([1.5, 4], [1.5, 4]);
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    expect(edgeOf(world, 'horizontal', across(1, 4))).toStrictEqual({ kind: 'window' });
  });

  test('a door has the state that was chosen, and the eraser takes edges away', async () => {
    const world = await table();
    edit();
    fireEvent.click(tool('Puerta'));
    fireEvent.click(tool('Abierta'));
    drag([2.5, 1], [2.5, 1]);
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    expect(edgeOf(world, 'horizontal', across(2, 1))).toStrictEqual({
      kind: 'door',
      state: 'open',
    });
    fireEvent.click(tool('Goma'));
    drag([2.5, 1], [2.5, 1]);
    await waitFor(() =>
      expect(edgeOf(world, 'horizontal', across(2, 1))).toStrictEqual({ kind: 'none' }),
    );
  });

  test('a secret door is kept for the game master and the party sees a wall', async () => {
    const world = await table();
    edit();
    fireEvent.click(tool('Puerta secreta'));
    fireEvent.click(tool('Con llave'));
    drag([4, 4.5], [4, 4.5]);
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    expect(edgeOf(world, 'vertical', down(4, 4))).toStrictEqual({
      kind: 'secretDoor',
      state: 'locked',
    });
    expect(
      edgeAt(store(world).shown as GridMap, { axis: 'vertical', index: down(4, 4) }),
    ).toStrictEqual(wall);
  });

  test('a press away from every line says nothing was marked, and an edge that is already so, that there is nothing to change', async () => {
    const world = await table({
      map: withEdgeAt(
        { ...openMap(8, 8), fog: false },
        { axis: 'vertical', index: down(3, 2) },
        wall,
      ),
    });
    edit();
    drag([3.5, 2.5], [3.5, 2.5]);
    expect(status()).toBe(
      'No hay tramos marcados: arrastra sobre las líneas del tablero o marca un lado con Mayús y flecha.',
    );
    drag([3, 2.5], [3, 2.5]);
    expect(status()).toBe('Ahí no hay nada que cambiar: ya está como lo has elegido.');
    expect(store(world).saves).toBe(0);
  });

  test('the server refusing says why, changes nothing and clears the run', async () => {
    const world = await table();
    edit();
    store(world).failNextWrite('unavailable');
    drag([3, 2.5], [3, 3.5]);
    await waitFor(() => expect(status()).toContain('dragón'));
    expect(edgeOf(world, 'vertical', down(3, 2))).toStrictEqual({ kind: 'none' });
    drag([3, 2.5], [3, 3.5]);
    await waitFor(() => expect(status()).toBe('Cambiados 2 tramos del tablero.'));
  });

  test('a second finger cancels the stroke', async () => {
    const world = await table();
    edit();
    fireEvent.pointerDown(canvas(), { ...mouse, ...at(3, 2.5) });
    fireEvent.pointerDown(canvas(), { ...mouse, pointerId: 2, ...at(5, 5) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...at(3, 2.5) });
    expect(store(world).saves).toBe(0);
  });

  test('with the editor off, a press does not draw', async () => {
    const world = await table();
    drag([3, 2.5], [3, 5.5]);
    expect(store(world).saves).toBe(0);
  });

  test('it cannot be turned on while looking as the group: the secret doors would be lost', async () => {
    const world = await table();
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), {
      target: { value: 'party' },
    });
    await waitFor(() => expect(world.gateway.views.at(-1)?.viewer).toBe('party'));
    expect(tool('Editar paredes').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(tool('Editar paredes'));
    expect(document.querySelector('.table-fog-bar')).toBeNull();
    expect(status()).toContain('mira el tablero como máster');
  });
});

describe('the wall editor with the keyboard', () => {
  test('the arrows move the cursor, Shift and an arrow marks a side, Enter applies', async () => {
    const world = await table();
    edit();
    key('ArrowRight');
    key('ArrowDown');
    key('ArrowRight', { shiftKey: true });
    expect(status()).toBe('1 tramo marcado. Intro los aplica.');
    key('ArrowDown', { shiftKey: true });
    expect(status()).toBe('2 tramos marcados. Intro los aplica.');
    key('Enter');
    await waitFor(() => expect(status()).toBe('Cambiados 2 tramos del tablero.'));
    const changed = [
      ...store(world).board.map.edges.vertical,
      ...store(world).board.map.edges.horizontal,
    ].filter((edge) => edge.kind === 'wall');
    expect(changed).toHaveLength(2);
  });

  test('every side of the cursor cell is its own edge', async () => {
    const world = await table();
    edit();
    key('ArrowUp', { shiftKey: true });
    key('ArrowLeft', { shiftKey: true });
    key('ArrowDown', { shiftKey: true });
    key('ArrowRight', { shiftKey: true });
    key('Enter');
    await waitFor(() => expect(status()).toBe('Cambiados 4 tramos del tablero.'));
    expect(store(world).saves).toBe(1);
  });

  test('the cursor stays on the map', async () => {
    const world = await table();
    edit();
    for (let step = 0; step < 20; step++) key('ArrowLeft');
    for (let step = 0; step < 20; step++) key('ArrowUp');
    key('ArrowLeft', { shiftKey: true });
    key('Enter');
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    expect(edgeOf(world, 'vertical', down(0, 0))).toStrictEqual(wall);
    for (let step = 0; step < 20; step++) key('ArrowRight');
    for (let step = 0; step < 20; step++) key('ArrowDown');
    key('ArrowRight', { shiftKey: true });
    key('Enter');
    await waitFor(() => expect(edgeOf(world, 'vertical', down(8, 7))).toStrictEqual(wall));
  });

  test('Enter with nothing marked says so, and Escape clears the marks and then leaves', async () => {
    const world = await table();
    edit();
    key('Enter');
    expect(status()).toBe(
      'No hay tramos marcados: arrastra sobre las líneas del tablero o marca un lado con Mayús y flecha.',
    );
    key('ArrowUp', { shiftKey: true });
    key('Escape');
    expect(status()).toBe('Marcas quitadas.');
    expect(document.querySelector('.table-fog-bar')).not.toBeNull();
    key('Enter');
    expect(store(world).saves).toBe(0);
    key('Escape');
    expect(document.querySelector('.table-fog-bar')).toBeNull();
    expect(status()).toBe('Editar paredes apagado.');
  });

  test('other keys are left alone, and with the editor off the arrows do nothing to it', async () => {
    await table();
    edit();
    const event = new KeyboardEvent('keydown', { key: 'q', cancelable: true });
    canvas().dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  test('with the editor off the keys mark nothing', async () => {
    const world = await table();
    key('ArrowUp', { shiftKey: true });
    key('Enter');
    expect(status()).not.toContain('marcado');
    expect(store(world).saves).toBe(0);
  });

  test('the Aplicar button sends what was marked', async () => {
    const world = await table();
    edit();
    expect(tool('Aplicar').getAttribute('aria-disabled')).toBe('true');
    key('ArrowUp', { shiftKey: true });
    expect(tool('Aplicar').getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(tool('Aplicar'));
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    expect(store(world).saves).toBe(1);
  });
});

describe('undoing the last batch of edges', () => {
  test('has nothing to undo at first', async () => {
    await table();
    edit();
    expect(tool('Deshacer el último cambio').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(tool('Deshacer el último cambio'));
    expect(status()).not.toContain('Deshecho');
  });

  test('sends the inverse batch, once, and puts every edge back as it was', async () => {
    const start = withEdgeAt(
      { ...openMap(8, 8), fog: false },
      { axis: 'vertical', index: down(3, 3) },
      {
        kind: 'secretDoor',
        state: 'locked',
      },
    );
    const world = await table({ map: start });
    const edges = vi.spyOn(world.gateway, 'edges');
    edit();
    drag([3, 2.5], [3, 4.5]);
    await waitFor(() => expect(status()).toBe('Cambiados 3 tramos del tablero.'));
    expect(edgeOf(world, 'vertical', down(3, 3))).toStrictEqual(wall);
    expect(tool('Deshacer el último cambio').getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(tool('Deshacer el último cambio'));
    await waitFor(() => expect(status()).toBe('Deshechos 3 tramos del tablero.'));
    expect(edges).toHaveBeenCalledTimes(2);
    expect(edgeOf(world, 'vertical', down(3, 3))).toStrictEqual({
      kind: 'secretDoor',
      state: 'locked',
    });
    expect(edgeOf(world, 'vertical', down(3, 2))).toStrictEqual({ kind: 'none' });
    expect(
      edgeAt(store(world).shown as GridMap, { axis: 'vertical', index: down(3, 3) }),
    ).toStrictEqual(wall);
    expect(tool('Deshacer el último cambio').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(tool('Deshacer el último cambio'));
    expect(edges).toHaveBeenCalledTimes(2);
  });

  test('still works after the table moved on, as long as those edges are as the batch left them', async () => {
    const world = await table();
    edit();
    drag([3, 2.5], [3, 2.5]);
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    store(world).board.version += 5;
    await reloaded(world);
    fireEvent.click(tool('Deshacer el último cambio'));
    await waitFor(() => expect(status()).toBe('Deshecho 1 tramo del tablero.'));
    expect(edgeOf(world, 'vertical', down(3, 2))).toStrictEqual({ kind: 'none' });
  });

  test('says it can no longer be undone when someone changed those edges since, and forgets the batch', async () => {
    const world = await table();
    edit();
    drag([3, 2.5], [3, 2.5]);
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    store(world).board.map = withEdgeAt(
      store(world).board.map,
      { axis: 'vertical', index: down(3, 2) },
      {
        kind: 'window',
      },
    );
    store(world).board.version += 1;
    await reloaded(world);
    fireEvent.click(tool('Deshacer el último cambio'));
    expect(status()).toBe('Ya no se puede deshacer: la mesa ha cambiado.');
    expect(edgeOf(world, 'vertical', down(3, 2))).toStrictEqual({ kind: 'window' });
    expect(tool('Deshacer el último cambio').getAttribute('aria-disabled')).toBe('true');
  });

  test('a refused undo keeps the batch to try again', async () => {
    const world = await table();
    edit();
    drag([3, 2.5], [3, 2.5]);
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    store(world).failNextWrite('unavailable');
    fireEvent.click(tool('Deshacer el último cambio'));
    await waitFor(() => expect(status()).toContain('dragón'));
    expect(tool('Deshacer el último cambio').getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(tool('Deshacer el último cambio'));
    await waitFor(() => expect(status()).toBe('Deshecho 1 tramo del tablero.'));
  });
});

describe('saving the changes in the original map', () => {
  const offer = () => maybe('Guardar también en el mapa original');
  const libraryEdge = async (maps: Awaited<ReturnType<typeof library>>) => {
    const stored = await maps.get(LIBRARY);
    return stored.ok && stored.value
      ? edgeAt(stored.value.map, { axis: 'vertical', index: down(3, 2) })
      : null;
  };

  test('is offered only after an edit, never before, and does nothing until it is pressed', async () => {
    const maps = await library();
    const world = await table({ sourceMapId: LIBRARY, maps });
    edit();
    await act(async () => {});
    expect(offer()).toBeNull();
    drag([3, 2.5], [3, 2.5]);
    await waitFor(() => expect(offer()).not.toBeNull());
    expect(await libraryEdge(maps)).toStrictEqual({ kind: 'none' });
    expect(edgeOf(world, 'vertical', down(3, 2))).toStrictEqual(wall);
  });

  test('pressing it puts the same edges on the library map, and it is no longer offered', async () => {
    const maps = await library();
    await table({ sourceMapId: LIBRARY, maps });
    edit();
    await act(async () => {});
    fireEvent.click(tool('Puerta secreta'));
    drag([3, 2.5], [3, 3.5]);
    await waitFor(() => expect(offer()).not.toBeNull());
    fireEvent.click(offer() as HTMLElement);
    await waitFor(() => expect(status()).toBe('Guardado también en el mapa original.'));
    expect(offer()).toBeNull();
    const stored = await maps.get(LIBRARY);
    expect(stored.ok && stored.value?.map.edges.vertical[down(3, 2)]).toStrictEqual({
      kind: 'secretDoor',
      state: 'closed',
    });
    expect(stored.ok && stored.value?.map.edges.vertical[down(3, 3)]).toStrictEqual({
      kind: 'secretDoor',
      state: 'closed',
    });
  });

  test('carries only what the table changed and the original lacks, and not what was put back', async () => {
    const maps = await library();
    await table({ sourceMapId: LIBRARY, maps });
    edit();
    await act(async () => {});
    drag([3, 2.5], [3, 2.5]);
    await waitFor(() => expect(offer()).not.toBeNull());
    fireEvent.click(tool('Deshacer el último cambio'));
    await waitFor(() => expect(offer()).toBeNull());
  });

  test('is not offered when the board came from no map', async () => {
    const maps = await library();
    await table({ maps });
    edit();
    drag([3, 2.5], [3, 2.5]);
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    expect(offer()).toBeNull();
  });

  test('is not offered when the map is no longer in the library', async () => {
    const maps = createFakeMapStore().as('ana');
    await table({ sourceMapId: LIBRARY, maps });
    edit();
    drag([3, 2.5], [3, 2.5]);
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    await act(async () => {});
    expect(offer()).toBeNull();
  });

  test('is not offered when the map changed size since the board was made', async () => {
    const maps = await library(openMap(9, 8));
    await table({ sourceMapId: LIBRARY, maps });
    edit();
    drag([3, 2.5], [3, 2.5]);
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    await act(async () => {});
    expect(offer()).toBeNull();
  });

  test('a library map edited elsewhere in between is not overwritten: it is read again and the game master may press again', async () => {
    const maps = await library();
    await table({ sourceMapId: LIBRARY, maps });
    edit();
    await act(async () => {});
    drag([3, 2.5], [3, 2.5]);
    await waitFor(() => expect(offer()).not.toBeNull());
    const read = await maps.get(LIBRARY);
    if (!read.ok || !read.value) throw new Error('the map must be there');
    await maps.update(
      {
        id: LIBRARY,
        name: 'Renombrada',
        map: withEdgeAt(
          read.value.map,
          { axis: 'horizontal', index: across(0, 0) },
          { kind: 'window' },
        ),
      },
      read.value.updatedAt,
    );
    fireEvent.click(offer() as HTMLElement);
    await waitFor(() => expect(status()).toContain('ha cambiado desde que lo llevaste'));
    expect(await libraryEdge(maps)).toStrictEqual({ kind: 'none' });
    fireEvent.click(offer() as HTMLElement);
    await waitFor(() => expect(status()).toBe('Guardado también en el mapa original.'));
    expect(await libraryEdge(maps)).toStrictEqual(wall);
    const now = await maps.get(LIBRARY);
    expect(now.ok && now.value?.name).toBe('Renombrada');
    expect(now.ok && now.value?.map.edges.horizontal[across(0, 0)]).toStrictEqual({
      kind: 'window',
    });
  });

  test('a library that cannot be written says so and keeps the offer', async () => {
    const maps = await library();
    await table({ sourceMapId: LIBRARY, maps });
    edit();
    await act(async () => {});
    drag([3, 2.5], [3, 2.5]);
    await waitFor(() => expect(offer()).not.toBeNull());
    vi.spyOn(maps, 'update').mockResolvedValueOnce({ ok: false, error: 'network' });
    fireEvent.click(offer() as HTMLElement);
    await waitFor(() =>
      expect(status()).toBe('No se ha podido guardar en el mapa original: inténtalo de nuevo.'),
    );
    expect(offer()).not.toBeNull();
  });

  test('is read again each time the editor is opened', async () => {
    const maps = await library();
    const get = vi.spyOn(maps, 'get');
    await table({ sourceMapId: LIBRARY, maps });
    edit();
    await act(async () => {});
    fireEvent.click(tool('Cerrar'));
    edit();
    await act(async () => {});
    expect(get).toHaveBeenCalledTimes(2);
  });

  test('a board that came from no map never asks the library', async () => {
    const maps = await library();
    const get = vi.spyOn(maps, 'get');
    await table({ maps });
    edit();
    await act(async () => {});
    expect(get).not.toHaveBeenCalled();
  });
});

describe('while something is being sent', () => {
  test('nothing else is taken: a press does not start a stroke and Enter does not send again', async () => {
    const world = await table();
    const real = world.gateway.edges;
    let release: () => void = () => {};
    const edges = vi.spyOn(world.gateway, 'edges').mockImplementationOnce(async (request) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return real(request);
    });
    edit();
    key('ArrowUp', { shiftKey: true });
    key('Enter');
    await waitFor(() => expect(edges).toHaveBeenCalledTimes(1));
    key('ArrowDown', { shiftKey: true });
    key('Enter');
    fireEvent.pointerDown(canvas(), { ...mouse, ...at(5, 5.5) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...at(5, 5.5) });
    expect(edges).toHaveBeenCalledTimes(1);
    release();
    await waitFor(() => expect(status()).toBe('Cambiado 1 tramo del tablero.'));
    expect(store(world).saves).toBe(1);
  });

  test('pressing the button of the original map twice writes it once', async () => {
    const maps = await library();
    await table({ sourceMapId: LIBRARY, maps });
    const update = vi.spyOn(maps, 'update');
    edit();
    await act(async () => {});
    drag([3, 2.5], [3, 2.5]);
    const offer = () => maybe('Guardar también en el mapa original') as HTMLElement;
    await waitFor(() => expect(offer()).not.toBeNull());
    const button = offer();
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(status()).toBe('Guardado también en el mapa original.'));
    expect(update).toHaveBeenCalledTimes(1);
  });
});

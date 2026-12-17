import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BoardFailure } from '../../../src/application/board/BoardGateway';
import { boardFailureMessage } from '../../../src/application/board/boardMessages';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import { withEdgeAt } from '../../../src/domain/board/doors';
import { horizontalIndex, verticalIndex } from '../../../src/domain/board/edges';
import type { Edge } from '../../../src/domain/board/GridMap';
import type { DistanceUnit } from '../../../src/domain/campaign/distanceUnit';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { openMap, withEdge, withWall } from '../../domain/board/moveFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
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
  vi.restoreAllMocks();
});

const fit = fitView({ width: 8, height: 8 }, { width: 800, height: 600 }, NO_INSET);
/** The screen point at a place of the map, given in cells. */
const at = (x: number, y: number) => ({
  clientX: fit.x + x * fit.cellPx,
  clientY: fit.y + y * fit.cellPx,
});
const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };
const touch = (pointerId: number) => ({ pointerType: 'touch', button: 0, pointerId });
const canvas = () => screen.getByRole('application');
const overlay = (selector: string) => document.querySelector(`.piece-overlay ${selector}`);
const status = () => document.querySelector('.table-board-status')?.textContent;

async function table(
  role: 'gm' | 'player' = 'player',
  map = { ...openMap(8, 8), fog: false },
  distanceUnit: DistanceUnit = 'm',
) {
  const world = await tableWorld(role, [{ id: A, name: 'La cripta', map }]);
  if (role === 'player') {
    await world.campaignStore
      .as('owner')
      .setTableSettings(world.campaignId, { ...DEFAULT_TABLE_SETTINGS, distanceUnit });
  } else {
    await world.campaignStore
      .as(USER)
      .setTableSettings(world.campaignId, { ...DEFAULT_TABLE_SETTINGS, distanceUnit });
  }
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

const store = (world: TableWorld) =>
  (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store;
const cell = (x: number, y: number) => at(x + 0.5, y + 0.5);

function carry(from: [number, number], to: [number, number], id = 1) {
  fireEvent.pointerDown(canvas(), { ...mouse, pointerId: id, ...cell(...from) });
  fireEvent.pointerMove(canvas(), { ...mouse, pointerId: id, ...cell(...to) });
}

async function drop(to: [number, number], id = 1) {
  await act(async () => {
    fireEvent.pointerUp(canvas(), { ...mouse, pointerId: id, ...cell(...to) });
  });
}

const SELECTED =
  'Ficha de Aldara elegida. Mueve con las flechas, P para la puerta, Escape para soltar.';
const door: Edge = { kind: 'door', state: 'closed' };

describe('dragging a token', () => {
  test('shows the route and its cost while it is carried, and walks it when dropped', async () => {
    const world = await table();
    const asked = world.gateway.views.length;
    carry([1, 1], [3, 1]);
    const shown = overlay('.piece-carry') as Element;
    expect(shown.getAttribute('data-kind')).toBe('go');
    expect(overlay('.piece-cost')?.textContent).toBe('3 m');
    expect(overlay('.piece-route')?.getAttribute('points')).toBeTruthy();
    expect(overlay('.piece-selected')).toBeTruthy();
    await drop([3, 1]);
    await waitFor(() => expect(status()).toBe('Te mueves 3 m.'));
    expect(store(world).moves).toStrictEqual([{ tokenId: MINE, to: { x: 3, y: 1 }, version: 7 }]);
    expect(overlay('.piece-carry')).toBeNull();
    expect(overlay('.piece-sent')).toBeNull();
    expect(world.gateway.views.length).toBeGreaterThan(asked);
  });

  test('says the route and the move in feet when the table counts in feet', async () => {
    await table('player', { ...openMap(8, 8), fog: false }, 'ft');
    carry([1, 1], [3, 1]);
    expect(overlay('.piece-cost')?.textContent).toBe('10 pies');
    await drop([3, 1]);
    await waitFor(() => expect(status()).toBe('Te mueves 10 pies.'));
  });

  test('says them in feet for the game master too, who moves a token that is not theirs', async () => {
    await table('gm', { ...openMap(8, 8), fog: false }, 'ft');
    carry([4, 4], [4, 6]);
    expect(overlay('.piece-cost')?.textContent).toBe('10 pies');
    await drop([4, 6]);
    await waitFor(() => expect(status()).toMatch(/ se mueve 10 pies\.$/));
  });

  test('a token carried by a corner of its cell lands on the cell under the pointer', async () => {
    const world = await table();
    fireEvent.pointerDown(canvas(), { ...mouse, ...at(1.9, 1.1) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...at(3.9, 1.1) });
    await drop([3, 1]);
    await waitFor(() => expect(status()).toBe('Te mueves 3 m.'));
    expect(store(world).moves[0]?.to).toStrictEqual({ x: 3, y: 1 });
  });

  test('a big token is carried by the cell it was taken by', async () => {
    const world = await tableWorld('player', [{ id: A, name: 'La cripta' }]);
    const mine = store(world).board.tokens[0] as { size: number; category: string };
    mine.size = 2;
    mine.category = 'large';
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
    });
    await screen.findByRole('application');
    await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
    carry([2, 2], [4, 3]);
    await drop([4, 3]);
    await waitFor(() => expect(status()).toContain('Te mueves'));
    expect(store(world).moves[0]?.to).toStrictEqual({ x: 3, y: 2 });
  });

  test('moving to a cell on the same column or row plans again', async () => {
    await table();
    carry([1, 1], [3, 1]);
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(3, 2) });
    expect(overlay('.piece-cost')?.textContent).toBe('3 m');
    expect(overlay('.piece-shadow')?.getAttribute('y')).toBe(
      String(Math.round(fit.y + 2 * fit.cellPx)),
    );
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(5, 2) });
    expect(overlay('.piece-cost')?.textContent).toBe('6 m');
  });

  test('a new action clears what the last one said while it waits', async () => {
    const world = await table();
    carry([1, 1], [4, 4]);
    await drop([4, 4]);
    expect(status()).toBe('No hay camino hasta ahí.');
    const real = world.gateway.move;
    let answer: () => void = () => {};
    world.gateway.move = (request) =>
      new Promise((resolve) => {
        answer = () => resolve(real(request));
      });
    carry([1, 1], [3, 1]);
    await drop([3, 1]);
    expect(status()).toBe('');
    await act(async () => answer());
    await waitFor(() => expect(status()).toBe('Te mueves 3 m.'));
  });

  test('moving within the same cell keeps the same plan', async () => {
    await table();
    carry([1, 1], [3, 1]);
    const before = overlay('.piece-route')?.getAttribute('points');
    fireEvent.pointerMove(canvas(), { ...mouse, ...at(3.7, 1.2) });
    expect(overlay('.piece-route')?.getAttribute('points')).toBe(before);
  });

  test('a cell out of reach is drawn in red with what it would cost, and is not sent', async () => {
    const world = await table('player', { ...openMap(12, 8), fog: false });
    const wide = fitView({ width: 12, height: 8 }, { width: 800, height: 600 }, NO_INSET);
    const point = (x: number, y: number) => ({
      clientX: wide.x + (x + 0.5) * wide.cellPx,
      clientY: wide.y + (y + 0.5) * wide.cellPx,
    });
    fireEvent.pointerDown(canvas(), { ...mouse, ...point(1, 1) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...point(9, 1) });
    expect(overlay('.piece-carry')?.getAttribute('data-kind')).toBe('far');
    expect(overlay('.piece-cost')?.textContent).toBe('12 m: no te llega');
    await act(async () => {
      fireEvent.pointerUp(canvas(), { ...mouse, ...point(9, 1) });
    });
    expect(status()).toContain('no te alcanza el movimiento');
    expect(store(world).moves).toStrictEqual([]);
  });

  test('a cell with no route is drawn in red without a cost, and says so when dropped', async () => {
    const world = await table();
    carry([1, 1], [4, 4]);
    expect(overlay('.piece-carry')?.getAttribute('data-kind')).toBe('blocked');
    expect(overlay('.piece-cost')).toBeNull();
    expect(overlay('.piece-route')).toBeNull();
    expect(overlay('.piece-shadow')).toBeTruthy();
    await drop([4, 4]);
    expect(status()).toBe('No hay camino hasta ahí.');
    expect(store(world).moves).toStrictEqual([]);
  });

  test('dropping it where it was does nothing, and keeps it chosen', async () => {
    const world = await table();
    carry([1, 1], [1, 1]);
    await drop([1, 1]);
    expect(status()).toBe(SELECTED);
    expect(store(world).moves).toStrictEqual([]);
    expect(overlay('.piece-carry')).toBeNull();
    expect(overlay('.piece-selected')).toBeTruthy();
  });

  test('while the server answers the token waits dimmed at its goal, and nothing else is taken', async () => {
    const world = await table();
    let answer: () => void = () => {};
    const real = world.gateway.move;
    const moves = vi.fn((request: Parameters<typeof real>[0]) => {
      return new Promise<Awaited<ReturnType<typeof real>>>((resolve) => {
        answer = () => resolve(real(request));
      });
    });
    world.gateway.move = moves;
    carry([1, 1], [3, 1]);
    await drop([3, 1]);
    expect(overlay('.piece-sent')).toBeTruthy();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    expect(overlay('.piece-carry')).toBeNull();
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    fireEvent.keyDown(canvas(), { key: 'p' });
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(1, 1) });
    expect(moves).toHaveBeenCalledTimes(1);
    await act(async () => answer());
    await waitFor(() => expect(overlay('.piece-sent')).toBeNull());
    expect(status()).toBe('Te mueves 3 m.');
  });

  test('a refusal puts it back and says why', async () => {
    const world = await table();
    const failure: BoardFailure = { ok: false, error: 'move_refused', reason: 'occupied', step: 1 };
    world.gateway.move = async () => failure;
    carry([1, 1], [3, 1]);
    await drop([3, 1]);
    await waitFor(() => expect(status()).toBe(boardFailureMessage(failure)));
    expect(overlay('.piece-sent')).toBeNull();
    expect(store(world).moves).toStrictEqual([]);
  });

  test('an old version loads the board again and says so', async () => {
    const world = await table();
    store(world).failNextWrite('stale');
    const asked = world.gateway.views.length;
    carry([1, 1], [3, 1]);
    await drop([3, 1]);
    await waitFor(() =>
      expect(status()).toBe(boardFailureMessage({ ok: false, error: 'stale_version' })),
    );
    expect(world.gateway.views.length).toBeGreaterThan(asked);
  });

  test('a refusal that is not about the board does not load it again', async () => {
    const world = await table();
    world.gateway.move = async () => ({ ok: false, error: 'network' });
    const asked = world.gateway.views.length;
    carry([1, 1], [3, 1]);
    await drop([3, 1]);
    await waitFor(() =>
      expect(status()).toBe(boardFailureMessage({ ok: false, error: 'network' })),
    );
    expect(world.gateway.views.length).toBe(asked);
  });

  test('a player cannot carry what is not theirs: the drag moves the map', async () => {
    const world = await table();
    carry([4, 4], [6, 4]);
    expect(overlay('.piece-carry')).toBeNull();
    expect(overlay('.piece-selected')).toBeNull();
    await drop([6, 4]);
    expect(store(world).moves).toStrictEqual([]);
  });

  test('the game master carries any token they see', async () => {
    const world = await table('gm');
    carry([4, 4], [4, 5]);
    await drop([4, 5]);
    await waitFor(() => expect(status()).toBe('Orco se mueve 1,5 m.'));
    expect(store(world).moves[0]?.tokenId).toBe(ORC);
  });

  test('a drag that starts on empty ground moves the map and picks nothing up', async () => {
    const world = await table();
    carry([6, 6], [7, 7]);
    expect(overlay('.piece-carry')).toBeNull();
    await drop([7, 7]);
    expect(store(world).moves).toStrictEqual([]);
  });

  test('a second finger, or the system, takes the token back', async () => {
    await table();
    fireEvent.pointerDown(canvas(), { ...touch(1), ...cell(1, 1) });
    fireEvent.pointerMove(canvas(), { ...touch(1), ...cell(3, 1) });
    expect(overlay('.piece-carry')).toBeTruthy();
    fireEvent.pointerDown(canvas(), { ...touch(2), ...cell(6, 6) });
    expect(overlay('.piece-carry')).toBeNull();
    fireEvent.pointerUp(canvas(), { ...touch(2), ...cell(6, 6) });
    fireEvent.pointerUp(canvas(), { ...touch(1), ...cell(3, 1) });
    fireEvent.pointerDown(canvas(), { ...mouse, pointerId: 3, ...cell(1, 1) });
    fireEvent.pointerMove(canvas(), { ...mouse, pointerId: 3, ...cell(3, 1) });
    fireEvent.pointerCancel(canvas(), { ...mouse, pointerId: 3 });
    expect(overlay('.piece-carry')).toBeNull();
  });

  test('Escape while carrying leaves nothing to drop', async () => {
    const world = await table();
    carry([1, 1], [3, 1]);
    fireEvent.keyDown(canvas(), { key: 'Escape' });
    expect(overlay('.piece-carry')).toBeNull();
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(4, 1) });
    await drop([4, 1]);
    expect(store(world).moves).toStrictEqual([]);
  });
});

const reloaded = async (world: TableWorld) => {
  const asked = world.gateway.views.length;
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
  await waitFor(() => expect(world.gateway.views.length).toBeGreaterThan(asked));
};
const STALE = boardFailureMessage({ ok: false, error: 'stale_version' });

describe('a board that changes under the hand', () => {
  test('a token that moved while it was carried is let go', async () => {
    const world = await table();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    const mine = store(world).board.tokens[0] as { x: number; y: number };
    mine.y = 2;
    store(world).board.version += 1;
    await reloaded(world);
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(3, 1) });
    expect(overlay('.piece-carry')).toBeNull();
    expect(status()).toBe(STALE);
    await drop([3, 1]);
    expect(store(world).moves).toStrictEqual([]);
  });

  test('a token that left the board is let go too', async () => {
    const world = await table();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    store(world).board.tokens.shift();
    store(world).board.version += 1;
    await reloaded(world);
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(3, 1) });
    expect(overlay('.piece-carry')).toBeNull();
    expect(status()).toBe(STALE);
  });

  test('a move is sent with the version the token was taken at, so that the server says it is old', async () => {
    const world = await table();
    const move = vi.spyOn(world.gateway, 'move');
    carry([1, 1], [3, 1]);
    store(world).board.version += 1;
    await reloaded(world);
    await drop([3, 1]);
    await waitFor(() => expect(status()).toBe(STALE));
    expect(move).toHaveBeenCalledWith(expect.objectContaining({ version: 7 }));
    expect(store(world).moves).toStrictEqual([]);
  });
});

describe('taking a token', () => {
  test('is announced once, when it is chosen', async () => {
    await table();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    expect(status()).toBe(SELECTED);
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(1, 1) });
    carry([1, 1], [4, 4]);
    await drop([4, 4]);
    expect(status()).toBe('No hay camino hasta ahí.');
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(1, 1) });
    expect(status()).toBe('No hay camino hasta ahí.');
  });

  test('where a door is within reach of the touch, is a touch on the door', async () => {
    const map = {
      ...withEdge(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, door),
      fog: false,
    };
    const world = await table('player', map);
    const inside = { clientX: at(2, 1.5).clientX - 5, clientY: at(2, 1.5).clientY };
    fireEvent.pointerDown(canvas(), { ...mouse, ...inside });
    await act(async () => {
      fireEvent.pointerUp(canvas(), { ...mouse, ...inside });
    });
    await waitFor(() => expect(status()).toBe('Puerta abierta.'));
    expect(
      (store(world).board.map.edges.vertical[verticalIndex(8, 2, 1)] as { state: string }).state,
    ).toBe('open');
    expect(store(world).moves).toStrictEqual([]);
  });

  test('where there is no door, dropping it in place leaves the message alone', async () => {
    await table();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    await act(async () => {
      fireEvent.pointerUp(canvas(), { ...mouse, ...cell(1, 1) });
    });
    expect(status()).toBe(SELECTED);
  });
});

describe('keys while the server answers', () => {
  test('the ones the table uses are still kept from the page, and the rest are not', async () => {
    const world = await table();
    world.gateway.move = () => new Promise<never>(() => {});
    carry([1, 1], [3, 1]);
    await drop([3, 1]);
    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      canvas().dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(press('ArrowRight')).toBe(true);
    expect(press('p')).toBe(true);
    expect(press('Enter')).toBe(true);
    expect(press('Escape')).toBe(true);
    expect(press('x')).toBe(false);
    expect(press('p')).toBe(true);
  });

  test('Escape with nothing chosen is not taken from the page', async () => {
    await table();
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    canvas().dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('the words around the board', () => {
  test('the message floats over the map, and the keyboard help is read with the summary', async () => {
    await table();
    const message = document.querySelector('.table-board-stage .table-board-status');
    expect(message?.getAttribute('role')).toBe('status');
    const described = (canvas().getAttribute('aria-describedby') ?? '').split(' ');
    expect(described).toHaveLength(2);
    expect(document.getElementById(described[1] as string)?.textContent).toBe(
      'Con el teclado: Intro elige tu ficha, las flechas la mueven una casilla, P abre o cierra la puerta de al lado y Escape suelta la ficha.',
    );
    expect(document.getElementById(described[0] as string)?.textContent).toContain('Aldara');
  });
});

describe('touching a door', () => {
  const eastOfMine = verticalIndex(8, 2, 1);
  const northOfMine = horizontalIndex(8, 1, 1);
  const withDoor = (edge: Edge = door) => ({
    ...withEdge(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, edge),
    fog: false,
  });
  const edgeState = (world: TableWorld) =>
    (store(world).board.map.edges.vertical[eastOfMine] as { state: string }).state;
  const tapAt = async (x: number, y: number) => {
    fireEvent.pointerDown(canvas(), { ...mouse, ...at(x, y) });
    await act(async () => {
      fireEvent.pointerUp(canvas(), { ...mouse, ...at(x, y) });
    });
  };

  test('opens a door beside the token, and closes it with the next touch', async () => {
    const world = await table('player', withDoor());
    await tapAt(2, 1.5);
    await waitFor(() => expect(status()).toBe('Puerta abierta.'));
    expect(edgeState(world)).toBe('open');
    await tapAt(2, 1.5);
    await waitFor(() => expect(status()).toBe('Puerta cerrada.'));
    expect(edgeState(world)).toBe('closed');
  });

  test('a door that another token stands against is not within reach of mine, on either axis', async () => {
    const edges = {
      horizontal: [...openMap(8, 8).edges.horizontal],
      vertical: [...openMap(8, 8).edges.vertical],
    };
    edges.horizontal[horizontalIndex(8, 1, 1)] = door;
    edges.vertical[verticalIndex(8, 5, 5)] = door;
    edges.vertical[verticalIndex(8, 0, 1)] = door;
    expect(verticalIndex(8, 0, 1)).toBe(horizontalIndex(8, 1, 1));
    const map = { ...openMap(8, 8), edges, fog: false };
    const world = await table('player', map);
    await tapAt(5, 5.5);
    expect(status()).toBe('Acércate a la puerta.');
    await tapAt(0, 1.5);
    expect(status()).toBe('Acércate a la puerta.');
    expect(store(world).board.map.edges.vertical[verticalIndex(8, 5, 5)]).toStrictEqual(door);
  });

  test('a touch on a door while one is being sent is left alone', async () => {
    const world = await table('player', withDoor());
    const asked = vi.fn(() => new Promise<never>(() => {}));
    world.gateway.door = asked;
    await tapAt(2, 1.5);
    await tapAt(2, 1.5);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(asked).toHaveBeenCalledWith({
      boardId: A,
      edge: { axis: 'vertical', index: eastOfMine },
      action: 'open',
    });
    expect(edgeState(world)).toBe('closed');
  });

  test('the doors that the token touches are marked', async () => {
    await table('player', withDoor());
    expect(document.querySelectorAll('.piece-overlay .piece-door')).toHaveLength(1);
  });

  test('a door away from the token says to come closer', async () => {
    const far = {
      ...withEdge(openMap(8, 8), { x: 5, y: 5 }, { x: 6, y: 5 }, door),
      fog: false,
    };
    const world = await table('player', far);
    await tapAt(6, 5.5);
    expect(status()).toBe('Acércate a la puerta.');
    expect(store(world).board.map.edges.vertical[verticalIndex(8, 6, 5)]).toStrictEqual(door);
  });

  test('the game master works any door, near a token or not', async () => {
    const far = { ...withEdge(openMap(8, 8), { x: 5, y: 5 }, { x: 6, y: 5 }, door), fog: false };
    const world = await table('gm', far);
    await tapAt(6, 5.5);
    await waitFor(() => expect(status()).toBe('Puerta abierta.'));
    expect(
      (store(world).board.map.edges.vertical[verticalIndex(8, 6, 5)] as { state: string }).state,
    ).toBe('open');
  });

  test('a locked door says so', async () => {
    await table('player', withDoor({ kind: 'door', state: 'locked' }));
    await tapAt(2, 1.5);
    await waitFor(() =>
      expect(status()).toBe(boardFailureMessage({ ok: false, error: 'door_locked' })),
    );
  });

  test('a touch that lands on no door, or that drags the map, does nothing', async () => {
    const world = await table('player', withDoor());
    const asked = vi.spyOn(world.gateway, 'door');
    await tapAt(5, 5);
    fireEvent.pointerDown(canvas(), { ...mouse, ...at(2, 1.5) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...at(2.5, 1.5) });
    await act(async () => {
      fireEvent.pointerUp(canvas(), { ...mouse, ...at(2.5, 1.5) });
    });
    expect(asked).not.toHaveBeenCalled();
    expect(status()).toBe('');
  });

  test('a cancelled touch is not a tap', async () => {
    const world = await table('player', withDoor());
    const asked = vi.spyOn(world.gateway, 'door');
    fireEvent.pointerDown(canvas(), { ...mouse, ...at(2, 1.5) });
    fireEvent.pointerCancel(canvas(), { ...mouse, ...at(2, 1.5) });
    expect(asked).not.toHaveBeenCalled();
  });

  test('P works the only door the token touches', async () => {
    const world = await table('player', withDoor());
    fireEvent.keyDown(canvas(), { key: 'p' });
    await waitFor(() => expect(status()).toBe('Puerta abierta.'));
    expect(edgeState(world)).toBe('open');
  });

  test('P with no door beside the token says so', async () => {
    await table();
    fireEvent.keyDown(canvas(), { key: 'P' });
    expect(status()).toBe('No tienes ninguna puerta al lado.');
  });

  test('with two doors P asks which, and the last arrow pressed says', async () => {
    let map = withDoor();
    map = withEdge(map, { x: 1, y: 0 }, { x: 1, y: 1 }, door);
    const world = await table('player', map);
    fireEvent.keyDown(canvas(), { key: 'p' });
    expect(status()).toContain('Hay varias puertas');
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    fireEvent.keyDown(canvas(), { key: 'ArrowUp' });
    await waitFor(() => expect(status()).toBe('No hay camino hasta ahí.'));
    fireEvent.keyDown(canvas(), { key: 'p' });
    await waitFor(() => expect(status()).toBe('Puerta abierta.'));
    expect((store(world).board.map.edges.horizontal[northOfMine] as { state: string }).state).toBe(
      'open',
    );
    expect(edgeState(world)).toBe('closed');
  });
});

describe('the keyboard', () => {
  test('Enter chooses the token, and the arrows move it one cell at a time', async () => {
    const world = await table();
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    expect(status()).toBe(SELECTED);
    expect(overlay('.piece-selected')).toBeTruthy();
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    await waitFor(() => expect(status()).toBe('Te mueves 1,5 m.'));
    fireEvent.keyDown(canvas(), { key: 'ArrowDown' });
    await waitFor(() => expect(store(world).moves).toHaveLength(2));
    expect(store(world).moves.map(({ to }) => to)).toStrictEqual([
      { x: 2, y: 1 },
      { x: 2, y: 2 },
    ]);
  });

  test('an arrow against a wall says there is no way', async () => {
    const walled = { ...withWall(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }), fog: false };
    const world = await table('player', walled);
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    expect(status()).toBe('No hay camino hasta ahí.');
    expect(store(world).moves).toStrictEqual([]);
  });

  test('Enter again changes nothing, and Escape lets go', async () => {
    await table();
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    expect(status()).toBe(SELECTED);
    fireEvent.keyDown(canvas(), { key: 'Escape' });
    expect(status()).toBe('Has soltado la ficha de Aldara.');
    expect(overlay('.piece-selected')).toBeNull();
  });

  test('Escape with nothing chosen says nothing', async () => {
    await table();
    fireEvent.keyDown(canvas(), { key: 'Escape' });
    expect(status()).toBe('');
  });

  test('without a chosen token the arrows pan the map and move nothing', async () => {
    const world = await table();
    fireEvent.keyDown(canvas(), { key: 'ArrowRight' });
    expect(store(world).moves).toStrictEqual([]);
    expect(status()).toBe('');
  });

  test('a person with no token of their own is told so', async () => {
    const world = await tableWorld('player', [{ id: A, name: 'La cripta' }]);
    store(world).board.tokens[0]!.ownerId = 'someone-else';
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
    });
    await screen.findByRole('application');
    await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    expect(status()).toBe('No tienes ninguna ficha que mover en este tablero.');
    fireEvent.keyDown(canvas(), { key: 'p' });
    expect(status()).toBe('No tienes ninguna ficha que mover en este tablero.');
  });

  test('other keys and chords with Ctrl, Meta or Alt are left alone', async () => {
    const world = await table();
    fireEvent.keyDown(canvas(), { key: 'x' });
    fireEvent.keyDown(canvas(), { key: 'Enter', ctrlKey: true });
    fireEvent.keyDown(canvas(), { key: 'Enter', metaKey: true });
    fireEvent.keyDown(canvas(), { key: 'Enter', altKey: true });
    fireEvent.keyDown(canvas(), { key: 'p', ctrlKey: true });
    expect(status()).toBe('');
    expect(overlay('.piece-selected')).toBeNull();
    expect(store(world).moves).toStrictEqual([]);
  });
});

describe('a secret door', () => {
  const eastOfMine = verticalIndex(8, 2, 1);
  const secret = (state: 'closed' | 'open' | 'locked' = 'closed'): Edge => ({
    kind: 'secretDoor',
    state,
  });
  const withSecret = (edge: Edge = secret()) => ({
    ...withEdge(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, edge),
    fog: false,
  });
  const edgeOf = (world: TableWorld) => store(world).board.map.edges.vertical[eastOfMine];
  const tapAt = async (x: number, y: number) => {
    fireEvent.pointerDown(canvas(), { ...mouse, ...at(x, y) });
    await act(async () => {
      fireEvent.pointerUp(canvas(), { ...mouse, ...at(x, y) });
    });
  };
  const choices = () => screen.queryAllByRole('menuitem').map((item) => item.textContent);

  test('a touch from the game master offers to find it, or to find it and open it', async () => {
    const world = await table('gm', withSecret());
    await tapAt(2, 1.5);
    expect(screen.getByRole('menu', { name: 'Puerta secreta' })).toBeTruthy();
    expect(choices()).toStrictEqual(['Descubrir la puerta secreta', 'Descubrir y abrir']);
    expect(document.activeElement?.textContent).toBe('Descubrir la puerta secreta');
    expect(edgeOf(world)).toStrictEqual(secret());
  });

  test('finding it makes it a closed door and says so', async () => {
    const world = await table('gm', withSecret());
    await tapAt(2, 1.5);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Descubrir la puerta secreta' }));
    await waitFor(() => expect(status()).toBe('Has descubierto la puerta secreta.'));
    expect(edgeOf(world)).toStrictEqual({ kind: 'door', state: 'closed' });
    expect(choices()).toStrictEqual([]);
  });

  test('finding and opening it leaves it an open door', async () => {
    const world = await table('gm', withSecret());
    await tapAt(2, 1.5);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Descubrir y abrir' }));
    await waitFor(() => expect(status()).toBe('Has descubierto y abierto la puerta secreta.'));
    expect(edgeOf(world)).toStrictEqual({ kind: 'door', state: 'open' });
  });

  test('a locked one is found and says that it stays locked', async () => {
    const world = await table('gm', withSecret(secret('locked')));
    await tapAt(2, 1.5);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Descubrir y abrir' }));
    await waitFor(() => expect(status()).toContain('sigue cerrada'));
    expect(edgeOf(world)).toStrictEqual({ kind: 'door', state: 'locked' });
  });

  test('the next touch works it as any door', async () => {
    await table('gm', withSecret());
    await tapAt(2, 1.5);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Descubrir la puerta secreta' }));
    await waitFor(() => expect(status()).toBe('Has descubierto la puerta secreta.'));
    await tapAt(2, 1.5);
    await waitFor(() => expect(status()).toBe('Puerta abierta.'));
  });

  test('Escape closes the choice and leaves the door secret', async () => {
    const world = await table('gm', withSecret());
    await tapAt(2, 1.5);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(choices()).toStrictEqual([]));
    expect(edgeOf(world)).toStrictEqual(secret());
  });

  test('the arrows move between the two choices, and other keys leave the focus', async () => {
    const world = await table('gm', withSecret());
    await tapAt(2, 1.5);
    const menu = screen.getByRole('menu');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toBe('Descubrir y abrir');
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement?.textContent).toBe('Descubrir la puerta secreta');
    fireEvent.keyDown(menu, { key: 'x' });
    expect(document.activeElement?.textContent).toBe('Descubrir la puerta secreta');
    expect(edgeOf(world)).toStrictEqual(secret());
  });

  test('Tab and a press elsewhere leave the choice', async () => {
    await table('gm', withSecret());
    await tapAt(2, 1.5);
    fireEvent.pointerDown(screen.getByRole('menuitem', { name: 'Descubrir y abrir' }));
    expect(choices()).toHaveLength(2);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Tab' });
    await waitFor(() => expect(choices()).toStrictEqual([]));
    await tapAt(2, 1.5);
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(choices()).toStrictEqual([]));
  });

  test('P with a token chosen offers the same choice', async () => {
    const world = await table('gm', withSecret());
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    fireEvent.keyDown(canvas(), { key: 'p' });
    expect(choices()).toStrictEqual(['Descubrir la puerta secreta', 'Descubrir y abrir']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Descubrir y abrir' }));
    await waitFor(() => expect(status()).toBe('Has descubierto y abierto la puerta secreta.'));
    expect(edgeOf(world)).toStrictEqual({ kind: 'door', state: 'open' });
  });

  test('the choice goes if the door is no longer secret', async () => {
    const world = await table('gm', withSecret());
    await tapAt(2, 1.5);
    store(world).board.map = withEdgeAt(
      store(world).board.map,
      { axis: 'vertical', index: eastOfMine },
      door,
    );
    fireEvent.click(screen.getByRole('menuitem', { name: 'Descubrir y abrir' }));
    await waitFor(() => expect(status()).toContain('ya no es secreta'));
  });

  test('a player sees a wall: touching it, or P, says nothing and asks nothing', async () => {
    const world = await table('player', withSecret());
    const asked = vi.spyOn(world.gateway, 'door');
    await tapAt(2, 1.5);
    fireEvent.keyDown(canvas(), { key: 'p' });
    expect(asked).not.toHaveBeenCalled();
    expect(choices()).toStrictEqual([]);
    expect(status()).toBe('No tienes ninguna puerta al lado.');
  });
});

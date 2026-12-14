import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { openMap } from '../../domain/board/moveFixtures';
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

const canvas = () => screen.getByRole('application');
const status = () => document.querySelector('.table-board-status')?.textContent;
const key = (name: string) => fireEvent.keyDown(canvas(), { key: name });
const undoButton = () => screen.queryByRole('button', { name: 'Deshacer el último movimiento' });
const enabled = () => undoButton()?.getAttribute('aria-disabled') === null;
const fake = (world: TableWorld) =>
  world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>;
const token = (world: TableWorld, id: string) =>
  fake(world).store.board.tokens.find((candidate) => candidate.id === id);

async function table(role: 'gm' | 'player' = 'gm') {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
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

/** Picks the orc with the keyboard and walks it one cell east. */
async function moveOrc(world: TableWorld) {
  key('Enter');
  key('Enter');
  key('ArrowRight');
  await waitFor(() => expect(token(world, ORC)?.x).toBe(5));
  await waitFor(() => expect(enabled()).toBe(true));
}

async function reloaded(world: TableWorld) {
  const asked = world.gateway.views.length;
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
  await waitFor(() => expect(world.gateway.views.length).toBeGreaterThan(asked));
  await act(async () => {});
}

describe('undoing the last move of the game master', () => {
  test('has a button only for the game master, and nothing to undo at first', async () => {
    await table();
    expect(undoButton()?.getAttribute('aria-disabled')).toBe('true');
  });

  test('a player has none', async () => {
    await table('player');
    expect(undoButton()).toBeNull();
  });

  test('sends the token back to the cell it left', async () => {
    const world = await table();
    await moveOrc(world);
    fireEvent.click(undoButton() as HTMLElement);
    await waitFor(() => expect(token(world, ORC)?.x).toBe(4));
    await waitFor(() => expect(status()).toBe('Movimiento deshecho: Orco vuelve a su casilla.'));
  });

  test('only once', async () => {
    const world = await table();
    await moveOrc(world);
    fireEvent.click(undoButton() as HTMLElement);
    await waitFor(() => expect(token(world, ORC)?.x).toBe(4));
    await waitFor(() => expect(undoButton()?.getAttribute('aria-disabled')).toBe('true'));
    const version = fake(world).store.board.version;
    fireEvent.click(undoButton() as HTMLElement);
    expect(fake(world).store.board.version).toBe(version);
  });

  test('is refused, saying it can no longer be undone, when the board changed meanwhile', async () => {
    const world = await table();
    await moveOrc(world);
    await fake(world)
      .as(USER)
      .patch({
        boardId: A,
        version: fake(world).store.board.version,
        tokenId: MINE,
        label: 'Aldara II',
      });
    fireEvent.click(undoButton() as HTMLElement);
    await waitFor(() => expect(status()).toBe('Ya no se puede deshacer: la mesa ha cambiado.'));
    expect(token(world, ORC)?.x).toBe(5);
    expect(undoButton()?.getAttribute('aria-disabled')).toBe('true');
  });

  test('says so when the token is gone', async () => {
    const world = await table();
    await moveOrc(world);
    await fake(world)
      .as(USER)
      .remove({ boardId: A, version: fake(world).store.board.version, tokenId: ORC });
    await reloaded(world);
    fireEvent.click(undoButton() as HTMLElement);
    expect(status()).toBe('Esa ficha ya no está sobre el tablero: recargando la mesa.');
  });

  test('says there is no way when something now holds the cell', async () => {
    const world = await table();
    await moveOrc(world);
    await fake(world)
      .as(USER)
      .place({
        boardId: A,
        version: fake(world).store.board.version,
        token: {
          label: 'Sombra',
          side: 'neutral',
          category: 'medium',
          x: 4,
          y: 4,
          speedFeet: 30,
          hidden: false,
        },
      });
    await reloaded(world);
    fireEvent.click(undoButton() as HTMLElement);
    expect(status()).toBe('No hay camino hasta ahí.');
    expect(undoButton()?.getAttribute('aria-disabled')).toBe('true');
  });

  test('a move down can be undone as well', async () => {
    const world = await table();
    key('Enter');
    key('Enter');
    key('ArrowDown');
    await waitFor(() => expect(token(world, ORC)?.y).toBe(5));
    await waitFor(() => expect(enabled()).toBe(true));
    fireEvent.click(undoButton() as HTMLElement);
    await waitFor(() => expect(token(world, ORC)?.y).toBe(4));
  });

  test('a refused move leaves nothing to undo', async () => {
    const world = await table();
    key('Enter');
    key('Enter');
    world.gateway.move = async () => ({ ok: false, error: 'move_blocked' });
    key('ArrowRight');
    await waitFor(() => expect(status()).toBe('Algo te cierra el paso: busca otro camino.'));
    expect(undoButton()?.getAttribute('aria-disabled')).toBe('true');
  });
});

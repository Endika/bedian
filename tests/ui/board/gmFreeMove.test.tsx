import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { describe, expect, test } from 'vitest';
import { openMap, withTerrain, withWall } from '../../domain/board/moveFixtures';
import { A, canvas, cell, onAScreen, openTable, status } from './tableStage';
import { type TableWorld, tableWorld } from './tableWorld';

const B = 'b0000000-0000-4000-8000-00000000000b';
const ORC = 'a0000000-0000-4000-8000-0000000000f1';

onAScreen();

const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };
const button = () => screen.queryByRole('button', { name: 'Movimiento libre' });
const note = () => document.querySelector('.table-board-free')?.textContent ?? null;
const orc = (world: TableWorld) =>
  world.fakes.get(A)?.store.board.tokens.find((token) => token.id === ORC);

/** Cut in two by a wall between columns 2 and 3, with a rock at (6, 6). */
function walled() {
  let map = withTerrain({ ...openMap(8, 8), fog: false }, { x: 6, y: 6 }, 'impassable');
  for (let y = 0; y < 8; y++) map = withWall(map, { x: 2, y }, { x: 3, y });
  return map;
}

async function table(
  role: 'gm' | 'player',
  boards = [{ id: A, name: 'La cripta', map: walled() }],
) {
  const world = await tableWorld(role, boards);
  openTable(world);
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return world;
}

async function drag(from: [number, number], to: [number, number]) {
  fireEvent.pointerDown(canvas(), { ...mouse, ...cell(...from) });
  fireEvent.pointerMove(canvas(), { ...mouse, ...cell(...to) });
  await act(async () => {
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(...to) });
  });
}

describe('the free move of the game master', () => {
  test('is a button only the game master has, off at first and with no note', async () => {
    await table('gm');
    expect(button()?.getAttribute('aria-pressed')).toBe('false');
    expect(button()?.dataset.tip).toBe(
      'Movimiento libre: desactivado · las fichas se mueven como las de los jugadores',
    );
    expect(note()).toBeNull();
    cleanup();
    await table('player');
    expect(button()).toBeNull();
    expect(note()).toBeNull();
  });

  test('is off, so a token cannot cross a wall: the drop leads nowhere', async () => {
    const world = await table('gm');
    await drag([4, 4], [1, 4]);
    expect(status()).toBe('No hay camino hasta ahí.');
    expect(orc(world)).toMatchObject({ x: 4, y: 4 });
  });

  test('is turned on to cross it, and says so while it is on', async () => {
    const world = await table('gm');
    fireEvent.click(button() as HTMLElement);
    expect(button()?.getAttribute('aria-pressed')).toBe('true');
    expect(note()).toBe('Movimiento libre activado: las fichas atraviesan muros.');
    expect(button()?.dataset.tip).toBe('Movimiento libre: activado · las fichas atraviesan muros');
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(4, 4) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(1, 4) });
    expect(document.querySelector('.piece-carry')?.getAttribute('data-kind')).toBe('go');
    expect(document.querySelector('.piece-cost')).toBeNull();
    expect(document.querySelector('.piece-route')).toBeNull();
    await act(async () => {
      fireEvent.pointerUp(canvas(), { ...mouse, ...cell(1, 4) });
    });
    await waitFor(() => expect(status()).toBe('Has colocado a Orco.'));
    expect(orc(world)).toMatchObject({ x: 1, y: 4 });
    expect(world.fakes.get(A)?.store.moves).toStrictEqual([
      { tokenId: ORC, to: { x: 1, y: 4 }, version: 7 },
    ]);
  });

  test('says why when the cell is rock, and moves nothing', async () => {
    const world = await table('gm');
    fireEvent.click(button() as HTMLElement);
    await drag([4, 4], [6, 6]);
    await waitFor(() =>
      expect(status()).toBe(
        'Ni con botas de siete leguas: ese terreno es intransitable, busca otro camino.',
      ),
    );
    expect(orc(world)).toMatchObject({ x: 4, y: 4 });
  });

  test('leaves a token that is dropped where it was', async () => {
    const world = await table('gm');
    fireEvent.click(button() as HTMLElement);
    await drag([4, 4], [4, 4]);
    expect(world.fakes.get(A)?.store.moves).toStrictEqual([]);
  });

  test('is turned off again, and walls hold once more', async () => {
    const world = await table('gm');
    fireEvent.click(button() as HTMLElement);
    fireEvent.click(button() as HTMLElement);
    expect(button()?.getAttribute('aria-pressed')).toBe('false');
    expect(button()?.dataset.tip).toBe(
      'Movimiento libre: desactivado · las fichas se mueven como las de los jugadores',
    );
    expect(note()).toBeNull();
    await drag([4, 4], [1, 4]);
    expect(orc(world)).toMatchObject({ x: 4, y: 4 });
  });

  test('does not leave a move to undo, as a walk back would meet the wall', async () => {
    await table('gm');
    fireEvent.click(button() as HTMLElement);
    await drag([4, 4], [1, 4]);
    await waitFor(() => expect(status()).toBe('Has colocado a Orco.'));
    expect(
      screen
        .getByRole('button', { name: 'Deshacer el último movimiento' })
        .getAttribute('aria-disabled'),
    ).toBe('true');
  });

  test('is not kept for another board', async () => {
    const world = await table('gm', [
      { id: A, name: 'La cripta', map: walled() },
      { id: B, name: 'El bosque', map: { ...openMap(8, 8), fog: false } },
    ]);
    fireEvent.click(button() as HTMLElement);
    expect(note()).not.toBeNull();
    fireEvent.change(await screen.findByRole('combobox', { name: 'Tablero' }), {
      target: { value: B },
    });
    await waitFor(() => expect(world.gateway.views.at(-1)?.boardId).toBe(B));
    await screen.findByRole('application', { name: /^Tablero El bosque/ });
    expect(button()?.getAttribute('aria-pressed')).toBe('false');
    expect(button()?.dataset.tip).toBe(
      'Movimiento libre: desactivado · las fichas se mueven como las de los jugadores',
    );
    expect(note()).toBeNull();
  });
});

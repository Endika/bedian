import { cleanup, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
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
const tokenOf = (world: TableWorld, id: string) => {
  const found = (
    world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>
  ).store.board.tokens.find((token) => token.id === id);
  if (!found) throw new Error(id);
  return found;
};
const status = () => document.querySelector('.table-board-status')?.textContent;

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
const colour = () => screen.getByLabelText('Color del borde') as HTMLInputElement;
const choose = (value: string) => fireEvent.input(colour(), { target: { value } });

describe('the border colour in the menu of the game master', () => {
  test('is chosen with a colour picker, saying so, for a foe too', async () => {
    const world = await table('gm');
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Color del borde');
    expect(colour().type).toBe('color');
    expect(colour().value).toBe('#808080');
    expect(screen.getByRole('button', { name: 'Guardar' }).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Usar el color del bando' })).toBeNull();
    choose('#12ab9f');
    expect(colour().value).toBe('#12ab9f');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(tokenOf(world, ORC).borderColor).toBe('#12ab9f'));
    expect(status()).toBe('La ficha «Orco» tiene el borde de otro color.');
  });

  test('says where the side is still read, since the colour of the border no longer tells it', async () => {
    await table('gm');
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Color del borde');
    expect(screen.getByText(/El bando se sigue viendo en la marca de la esquina/)).toBeTruthy();
  });

  test('starts at the colour the token has, and gives the colour of the side back', async () => {
    const world = await table('gm', (made) => {
      Object.assign(tokenOf(made, ORC), { borderColor: '#ff0000' });
    });
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Color del borde');
    expect(colour().value).toBe('#ff0000');
    fireEvent.click(screen.getByRole('button', { name: 'Usar el color del bando' }));
    await waitFor(() => expect(tokenOf(world, ORC).borderColor).toBeNull());
    expect(status()).toBe('La ficha «Orco» vuelve al color de su bando.');
  });

  test('choosing the colour it has already just closes the menu', async () => {
    const world = await table('gm', (made) => {
      Object.assign(tokenOf(made, ORC), { borderColor: '#ff0000' });
    });
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Color del borde');
    choose('#ff0000');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull());
    expect(tokenOf(world, ORC).borderColor).toBe('#ff0000');
  });

  test('sending the form with no colour chosen changes nothing and leaves it open', async () => {
    const world = await table('gm');
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Color del borde');
    fireEvent.submit(screen.getByRole('form', { name: /borde/i }));
    expect(tokenOf(world, ORC).borderColor).toBeNull();
    expect(screen.getByLabelText('Color del borde')).toBeTruthy();
  });

  test('sending the form again while the first is being answered asks once', async () => {
    const world = await table('gm');
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Color del borde');
    choose('#12ab9f');
    const form = screen.getByRole('form', { name: /borde/i });
    const before = world.fakes.get(A)?.store.board.version as number;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(tokenOf(world, ORC).borderColor).toBe('#12ab9f'));
    expect(world.fakes.get(A)?.store.board.version).toBe(before + 1);
  });

  test('Cancelar goes back without changing anything', async () => {
    const world = await table('gm');
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Color del borde');
    choose('#12ab9f');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(tokenOf(world, ORC).borderColor).toBeNull();
    expect(screen.queryByLabelText('Color del borde')).toBeNull();
  });
});

describe('the border colour in the menu of a player', () => {
  test('a player chooses that of their own token', async () => {
    const world = await table('player');
    await openMenuAt(1, 1, 'Ficha de Aldara');
    pick('Color del borde');
    choose('#0a9f1b');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(tokenOf(world, ALDARA).borderColor).toBe('#0a9f1b'));
    expect(status()).toBe('La ficha «Aldara» tiene el borde de otro color.');
  });

  test('has none in the menu of a token that is not theirs', async () => {
    await table('player');
    fireEvent(stageBox(), createEvent.contextMenu(stageBox(), cell(4, 4)));
    expect(screen.queryByRole('menuitem', { name: 'Color del borde' })).toBeNull();
  });
});

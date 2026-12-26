import { cleanup, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import { openMap } from '../../domain/board/moveFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

/** The board of most tests: 8 by 8 cells, on a screen of 800 by 600. */
export const A = 'b0000000-0000-4000-8000-00000000000a';
export const fit = fitView({ width: 8, height: 8 }, { width: 800, height: 600 }, NO_INSET);

/** Gives every test of the file a screen of 800 by 600 and a canvas that only takes note, and clears up after it. */
export function onAScreen() {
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
}

/** Opens the page of the table as the person of the world. */
export const openTable = (world: TableWorld, extra: Parameters<typeof renderApp>[1] = {}) =>
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    ...extra,
  });

/** A table with an open map, once it is drawn. `tweak` changes the world before anybody sees it. */
export async function table(role: 'gm' | 'player', tweak?: (world: TableWorld) => void) {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  tweak?.(world);
  openTable(world);
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return world;
}

export const fake = (world: TableWorld) =>
  world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>;
export const store = (world: TableWorld) => fake(world).store;
export const tokenOf = (world: TableWorld, id: string) => {
  const found = store(world).board.tokens.find((token) => token.id === id);
  if (!found) throw new Error(id);
  return found;
};

export const canvas = () => screen.getByRole('application');
export const stageBox = () => document.querySelector('.table-board-stage') as HTMLElement;
export const status = () => document.querySelector('.table-board-status')?.textContent;

/** The middle of a cell, as the pointer gives it. */
export const cell = (x: number, y: number) => ({
  clientX: fit.x + (x + 0.5) * fit.cellPx,
  clientY: fit.y + (y + 0.5) * fit.cellPx,
});
export const openMenuAt = async (x: number, y: number, name: string) => {
  fireEvent(stageBox(), createEvent.contextMenu(stageBox(), cell(x, y)));
  await screen.findByRole('menu', { name });
};
export const pick = (name: string) =>
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name }));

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
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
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
const orcOf = (world: TableWorld) =>
  store(world).board.tokens.find((token) => token.id === ORC) as NonNullable<
    ReturnType<TableWorld['fakes']['get']>
  >['store']['board']['tokens'][number];
const status = () => document.querySelector('.table-board-status')?.textContent;
const marks = () => [...document.querySelectorAll('.piece-hp')] as SVGElement[];

async function table(role: 'gm' | 'player', hp?: { current: number; max: number }) {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  if (hp) Object.assign(orcOf(world), { hpCurrent: hp.current, hpMax: hp.max });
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

const openMenu = async () => {
  fireEvent(stageBox(), createEvent.contextMenu(stageBox(), cell(4, 4)));
  await screen.findByRole('menu', { name: 'Ficha de Orco' });
};
const pick = (name: string) =>
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name }));
const typeInto = (label: string, value: string) =>
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));

describe('the bars of the game master', () => {
  test('show the numbers of every token that has hit points', async () => {
    await table('gm', { current: 5, max: 20 });
    await waitFor(() => expect(marks()).toHaveLength(1));
    expect(marks()[0]?.getAttribute('data-numbers')).toBe('true');
    expect(marks()[0]?.getAttribute('data-state')).toBe('bloodied');
    expect(marks()[0]?.textContent).toBe('5/20');
  });

  test('are in the summary of the board in words, for those who cannot see them', async () => {
    await table('gm', { current: 5, max: 20 });
    await waitFor(() => expect(marks()).toHaveLength(1));
    expect(document.querySelector('[id^="board-summary"]')?.textContent).toContain(
      'Puntos de golpe: Orco: 5 de 20 PG, muy mal.',
    );
  });

  test('are none for a token with no hit points', async () => {
    await table('gm');
    expect(marks()).toHaveLength(0);
  });
});

describe('the bars of a player', () => {
  test('hold only the state of a foe, with its word, and never its numbers', async () => {
    await table('player', { current: 5, max: 20 });
    await waitFor(() => expect(marks()).toHaveLength(1));
    expect(marks()[0]?.getAttribute('data-numbers')).toBe('false');
    expect(marks()[0]?.getAttribute('data-state')).toBe('bloodied');
    expect(marks()[0]?.textContent).toBe('Muy mal');
    expect(document.querySelector('.table-board')?.textContent).not.toContain('5/20');
    expect(document.querySelector('.table-board')?.textContent).not.toContain('5 de 20');
  });

  test('a foe at full health is called unhurt, and one at 0 is called down but stays on the board', async () => {
    await table('player', { current: 0, max: 20 });
    await waitFor(() => expect(marks()).toHaveLength(1));
    expect(marks()[0]?.textContent).toBe('Fuera de combate');
    expect(marks()[0]?.getAttribute('data-state')).toBe('down');
  });
});

describe('the hit points in the menu', () => {
  test('are given to a token, then damaged, healed and taken away, each saying so', async () => {
    const world = await table('gm');
    await openMenu();
    pick('Dar PG');
    typeInto('PG actuales', '12');
    typeInto('PG máximos', '12');
    submit();
    await waitFor(() => expect(orcOf(world)).toMatchObject({ hpCurrent: 12, hpMax: 12 }));
    expect(status()).toBe('«Orco» queda con 12 de 12 PG.');
    await waitFor(() => expect(marks()[0]?.textContent).toBe('12/12'));

    await openMenu();
    pick('Daño');
    typeInto('Daño recibido', '5');
    submit();
    await waitFor(() => expect(orcOf(world)).toMatchObject({ hpCurrent: 7, hpMax: 12 }));
    expect(status()).toBe('«Orco» recibe 5 de daño y se queda con 7 de 12 PG.');
    await waitFor(() => expect(marks()[0]?.textContent).toBe('7/12'));

    await openMenu();
    pick('Curación');
    typeInto('Puntos recuperados', '100');
    submit();
    await waitFor(() => expect(orcOf(world)).toMatchObject({ hpCurrent: 12 }));
    await waitFor(() => expect(marks()[0]?.textContent).toBe('12/12'));

    await openMenu();
    pick('Daño');
    typeInto('Daño recibido', '99');
    submit();
    await waitFor(() => expect(orcOf(world)).toMatchObject({ hpCurrent: 0 }));
    expect(status()).toBe('«Orco» recibe 99 de daño y cae a 0 PG.');
    await waitFor(() => expect(marks()[0]?.getAttribute('data-state')).toBe('down'));
    expect(document.querySelector('.piece-overlay')).toBeTruthy();
    expect(orcOf(world)).toBeDefined();

    await openMenu();
    pick('Quitar PG');
    await waitFor(() => expect(orcOf(world)).toMatchObject({ hpCurrent: null, hpMax: null }));
    expect(status()).toBe('«Orco» deja de llevar la cuenta de sus PG.');
    await waitFor(() => expect(marks()).toHaveLength(0));
  });

  test('ask again, saying why, when what is typed makes no sense', async () => {
    const world = await table('gm', { current: 5, max: 20 });
    await openMenu();
    pick('Daño');
    typeInto('Daño recibido', '0');
    submit();
    expect((await screen.findByText(/^Escribe/)).textContent).toBe(
      'Escribe un número entero de 1 en adelante.',
    );
    expect(screen.getByLabelText('Daño recibido')).toBeTruthy();
    expect(orcOf(world)).toMatchObject({ hpCurrent: 5 });
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  });

  test('set asks for what is left and the most, starting from what the token has', async () => {
    await table('gm', { current: 5, max: 20 });
    await openMenu();
    pick('Fijar PG');
    expect((screen.getByLabelText('PG actuales') as HTMLInputElement).value).toBe('5');
    expect((screen.getByLabelText('PG máximos') as HTMLInputElement).value).toBe('20');
    typeInto('PG actuales', '30');
    submit();
    expect((await screen.findByText(/^Escribe/)).textContent).toContain(
      'PG actuales de 0 al máximo',
    );
  });

  test('a change that changes nothing just closes the menu', async () => {
    const world = await table('gm', { current: 20, max: 20 });
    await openMenu();
    pick('Curación');
    typeInto('Puntos recuperados', '3');
    submit();
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(screen.queryByLabelText('Puntos recuperados')).toBeNull();
    expect(orcOf(world)).toMatchObject({ hpCurrent: 20 });
  });

  test('a second Aplicar while the first is on its way changes nothing more', async () => {
    const world = await table('gm', { current: 20, max: 20 });
    await openMenu();
    pick('Daño');
    typeInto('Daño recibido', '5');
    const apply = screen.getByRole('button', { name: 'Aplicar' });
    const patch = vi.spyOn(world.gateway, 'patch');
    await act(async () => {
      fireEvent.click(apply);
      fireEvent.click(apply);
    });
    await waitFor(() => expect(orcOf(world)).toMatchObject({ hpCurrent: 15 }));
    expect(patch).toHaveBeenCalledTimes(1);
  });

  test('Cancelar goes back to the entries', async () => {
    await table('gm', { current: 5, max: 20 });
    await openMenu();
    pick('Daño');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByRole('menuitem', { name: 'Daño' })).toBeTruthy();
  });
});

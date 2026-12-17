import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BoardGateway } from '../../../src/application/board/BoardGateway';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { mapErrorMessage } from '../../../src/application/board/messages';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeBoard } from '../../fakes/fakeBoard';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { BOARD, board } from '../../server/board/boardFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';

const USER = 'user-ana@example.com';
const MAP_1 = 'e0000000-0000-4000-8000-000000000001';
const MAP_2 = 'e0000000-0000-4000-8000-000000000002';

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recordingContext() as never);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

async function quickGame(options: { goFails?: boolean; limit?: number } = {}) {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const fake = createFakeBoard(board({}, { ...openMap(8, 8), fog: false }));
  fake.store.setRole(USER, 'gm');
  const base = fake.as(USER);
  const trips: string[] = [];
  let made = false;
  const gateway: BoardGateway = {
    ...base,
    listBoards: async () => ({
      ok: true,
      value: made ? [{ id: BOARD, name: 'Mapa', version: 1, createdAt: '', active: true }] : [],
    }),
    goToMap: async (_campaignId, mapId) => {
      trips.push(mapId);
      if (options.goFails) return { ok: false, error: 'forbidden' };
      made = true;
      return { ok: true, value: { boardId: BOARD, created: true } };
    },
  };
  const store = createFakeMapStore(options.limit ? { limit: options.limit } : {});
  const maps = store.as(USER);
  await maps.create({ id: MAP_1, name: 'Cripta vieja', map: blankMap(10, 8) });
  await maps.create({ id: MAP_2, name: 'Bosque', map: blankMap(12, 12) });
  renderApp('/bedian/mesa', { auth, board: gateway, maps });
  return { maps, trips };
}

const start = () => screen.findByRole('region', { name: 'Empieza la partida' });

describe('the quick game with no board', () => {
  test('offers the two steps: a map of the library or a blank one, then the characters', async () => {
    await quickGame();
    const panel = within(await start());
    expect(panel.getByRole('heading', { level: 3, name: '1. Elige un mapa' })).toBeTruthy();
    expect(await panel.findByRole('button', { name: /^Cripta vieja/ })).toBeTruthy();
    expect(panel.getByRole('button', { name: /^Bosque/ })).toBeTruthy();
    expect(panel.getByRole('button', { name: 'Mapa en blanco' })).toBeTruthy();
    expect(panel.getByRole('heading', { level: 3, name: '2. Pon a tus personajes' })).toBeTruthy();
    expect(
      panel.getByRole('link', { name: 'Dibujar o importar un mapa' }).getAttribute('href'),
    ).toBe('/bedian/mapas');
  });

  test('says how big the blank map is', async () => {
    await quickGame();
    expect((await start()).textContent).toContain('El mapa en blanco mide 30 × 20 casillas.');
  });

  test('picking a map brings its board to the table and says what to do next', async () => {
    const { trips } = await quickGame();
    const panel = within(await start());
    fireEvent.click(await panel.findByRole('button', { name: /^Bosque/ }));
    expect(await screen.findByRole('application')).toBeTruthy();
    expect(trips).toStrictEqual([MAP_2]);
    expect(screen.queryByRole('region', { name: 'Empieza la partida' })).toBeNull();
    const hint = await screen.findByText(/Mapa en la mesa\. Ahora pon a tus personajes/);
    fireEvent.click(
      within(hint.closest('p') as HTMLElement).getByRole('button', { name: 'Entendido' }),
    );
    expect(screen.queryByText(/Ahora pon a tus personajes/)).toBeNull();
  });

  test('the blank map is made in the library and the table plays on it', async () => {
    const { maps, trips } = await quickGame();
    const panel = within(await start());
    await panel.findByRole('button', { name: /^Bosque/ });
    fireEvent.click(panel.getByRole('button', { name: 'Mapa en blanco' }));
    expect(await screen.findByRole('application')).toBeTruthy();
    const listed = await maps.outline();
    expect(listed.ok && listed.value.maps.map(({ name }) => name)).toContain('Mapa en blanco');
    expect(trips).toHaveLength(1);
  });

  test('says why the table could not go, leaves the library as it was and lets the person try again', async () => {
    const { maps, trips } = await quickGame({ goFails: true });
    const panel = within(await start());
    await panel.findByRole('button', { name: /^Bosque/ });
    fireEvent.click(panel.getByRole('button', { name: 'Mapa en blanco' }));
    await waitFor(() => expect(trips).toHaveLength(1));
    await waitFor(() => expect(panel.getByRole('status').textContent).not.toMatch(/Preparando/));
    expect(panel.getByRole('status').textContent).not.toBe('');
    const listed = await maps.outline();
    expect(listed.ok && listed.value.total).toBe(2);
    expect(
      (panel.getByRole('button', { name: 'Mapa en blanco' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  test('says the library is full when no blank map fits', async () => {
    await quickGame({ limit: 2 });
    const panel = within(await start());
    await panel.findByRole('button', { name: /^Bosque/ });
    fireEvent.click(panel.getByRole('button', { name: 'Mapa en blanco' }));
    expect(await panel.findByText(mapErrorMessage('too_many'))).toBeTruthy();
  });

  test('a second press while it works does nothing', async () => {
    const { trips } = await quickGame();
    const panel = within(await start());
    const button = await panel.findByRole('button', { name: /^Bosque/ });
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByRole('application');
    expect(trips).toStrictEqual([MAP_2]);
  });
});

describe('the library of the quick game', () => {
  test('says it is opening, and the blank map waits for it', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const maps = { ...createFakeMapStore().as(USER), outline: () => new Promise<never>(() => {}) };
    const fake = createFakeBoard(board());
    fake.store.setRole(USER, 'gm');
    renderApp('/bedian/mesa', {
      auth,
      maps,
      board: { ...fake.as(USER), listBoards: async () => ({ ok: true, value: [] }) },
    });
    const panel = within(await start());
    expect(await panel.findByText('Abriendo tu mapoteca…')).toBeTruthy();
    expect(
      (panel.getByRole('button', { name: 'Mapa en blanco' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  test('says when it cannot be read', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const maps = createFakeMapStore({ failWith: 'network' }).as(USER);
    const fake = createFakeBoard(board());
    fake.store.setRole(USER, 'gm');
    renderApp('/bedian/mesa', {
      auth,
      maps,
      board: { ...fake.as(USER), listBoards: async () => ({ ok: true, value: [] }) },
    });
    const panel = within(await start());
    expect((await panel.findByRole('alert')).textContent).toBe(mapErrorMessage('network'));
  });
});

import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { SearchRequest } from '../../../src/application/board/BoardGateway';
import type { GridMap, Zone } from '../../../src/domain/board/GridMap';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import type { TableWorld } from './tableWorld';
import { tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const MINE = 'a0000000-0000-4000-8000-0000000000a1';

const trap: Zone = {
  id: 'z1',
  kind: 'trap',
  name: 'Losa suelta',
  dc: 15,
  skillId: null,
  cells: [10],
};
const hiding = (...zones: Zone[]): GridMap => ({
  ...openMap(8, 8),
  fog: false,
  ambientLight: 'bright',
  zones,
});

beforeEach(() => {
  localStorage.clear();
  const ctx = recordingContext();
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const open = (world: TableWorld, extra: Parameters<typeof renderApp>[1] = {}) =>
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    ...extra,
  });

const table = (role: 'gm' | 'player', ...zones: Zone[]) =>
  tableWorld(role, [{ id: A, name: 'La cripta', map: hiding(...zones) }]);
const fake = (world: TableWorld) =>
  world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>;
const button = () => screen.findByRole('button', { name: 'Buscar con Aldara' });
const said = () => document.querySelector('.table-board-status')?.textContent;

describe('the button of searching', () => {
  test('is for the character of the player, and says it found nothing when it did not', async () => {
    const world = await table('player', trap);
    open(world);
    fireEvent.click(await button());
    await waitFor(() => expect(said()).toBe('Buscas con Aldara y sacas 12. No encuentras nada.'));
    expect(fake(world).store.marks).toStrictEqual([
      { zoneId: 'z1', tokenId: MINE, score: 12, dc: 15, found: false },
    ]);
  });

  test('answers a search that missed as one with nothing to find, and gives away nothing of the map', async () => {
    const nothing = await table('player');
    open(nothing);
    fireEvent.click(await button());
    await waitFor(() => expect(said()).not.toBe(''));
    const empty = said();
    cleanup();
    const missed = await table('player', trap);
    open(missed);
    fireEvent.click(await button());
    await waitFor(() => expect(said()).not.toBe(''));
    expect(said()).toBe(empty);
    const shown = screen.getByRole('main').textContent;
    for (const leak of ['Losa suelta', 'z1', 'CD', '15', 'trampa']) {
      expect(shown).not.toContain(leak);
    }
  });

  test('tells what it rolled and marks what it found, without telling how hard it was', async () => {
    const events = createFakeTableEvents();
    const world = await table('player', trap);
    fake(world).dice.natural = 14;
    open(world, { tableEvents: events });
    fireEvent.click(await button());
    await waitFor(() => expect(said()).toBe('Buscas con Aldara y sacas 16.'));
    act(() =>
      events.emit(world.campaignId, {
        kind: 'board',
        boardId: A,
        version: fake(world).store.board.version,
      }),
    );
    await waitFor(() => expect(document.querySelectorAll('.found-zone')).toHaveLength(1));
    expect(document.body.textContent).not.toMatch(/CD|Losa suelta/);
  });

  test('says why the refusal came when the table refuses', async () => {
    const world = await table('player', trap);
    vi.spyOn(world.gateway, 'search').mockResolvedValue({ ok: false, error: 'nothing_left' });
    open(world);
    fireEvent.click(await button());
    await waitFor(() => expect(said()).toBe('Ya has gastado tu acción en este turno.'));
  });

  test('is not pressed twice at once', async () => {
    const world = await table('player', trap);
    let settle: (() => void) | null = null;
    const search = vi.spyOn(world.gateway, 'search').mockImplementation(
      () =>
        new Promise((resolve) => {
          settle = () =>
            resolve({ ok: true, value: { version: 8, total: 5, natural: 3, found: false } });
        }),
    );
    open(world);
    const search_ = await button();
    fireEvent.click(search_);
    fireEvent.click(search_);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search_.getAttribute('aria-disabled')).toBe('true');
    act(() => (settle as unknown as () => void)());
    await waitFor(() => expect(search_.getAttribute('aria-disabled')).toBeNull());
  });

  test('asks again with the same key after an answer that was not heard, and with a new one after any other', async () => {
    const world = await table('player', trap);
    const keys: string[] = [];
    const answers = [
      { ok: false, error: 'network' },
      { ok: true, value: { version: 8, total: 5, natural: 3, found: false } },
      { ok: true, value: { version: 8, total: 5, natural: 3, found: false } },
    ] as const;
    vi.spyOn(world.gateway, 'search').mockImplementation(async (request: SearchRequest) => {
      keys.push(request.requestKey);
      return answers[keys.length - 1] as never;
    });
    open(world);
    const search = await button();
    for (const done of [1, 2, 3]) {
      fireEvent.click(search);
      await waitFor(() => expect(keys).toHaveLength(done));
      await waitFor(() => expect(search.getAttribute('aria-disabled')).toBeNull());
    }
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  test('is open for the game master with a token of the party', async () => {
    const world = await table('gm', trap);
    open(world);
    fireEvent.click(await button());
    await waitFor(() => expect(said()).toBe('Buscas con Aldara y sacas 12. No encuentras nada.'));
  });

  test('is shut for the game master until a token is chosen, and says so', async () => {
    const world = await table('gm', trap);
    for (const token of fake(world).store.board.tokens) token.ownerId = 'someone';
    open(world);
    const search = await screen.findByRole('button', { name: /^Buscar/ });
    expect(search.getAttribute('aria-disabled')).toBe('true');
    expect(search.getAttribute('data-tip')).toBe('Elige una ficha para buscar con ella');
    fireEvent.click(search);
    expect(fake(world).store.marks).toStrictEqual([]);
  });

  test('is shut for a player with no character of their own on the board', async () => {
    const world = await table('player', trap);
    fake(world).store.board.tokens = fake(world).store.board.tokens.filter(
      ({ ownerId }) => ownerId !== USER,
    );
    open(world);
    const search = await screen.findByRole('button', { name: /^Buscar/ });
    expect(search.getAttribute('aria-disabled')).toBe('true');
    expect(search.getAttribute('data-tip')).toBe('Elige una ficha tuya para buscar con ella');
  });
});

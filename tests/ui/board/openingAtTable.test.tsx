import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const map: GridMap = { ...openMap(8, 8), fog: false };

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

const table = (role: 'gm' | 'player') => tableWorld(role, [{ id: A, name: 'La cripta', map }]);
const board = () => screen.findByRole('application');

describe('where a table opens', () => {
  const sitDown = async (world: TableWorld) => {
    const made = await world.seats.addSeat(world.campaignId, 'player');
    if (!made.ok) throw new Error(made.error);
    await world.seats.takeSeat(made.value);
  };
  const runBy = async (world: TableWorld, gmMode: 'ia' | 'copiloto' | 'humano') => {
    const result = await world.campaignStore
      .as(USER)
      .setTableSettings(world.campaignId, { ...DEFAULT_TABLE_SETTINGS, gmMode });
    if (!result.ok) throw new Error(result.error);
  };
  const looking = () =>
    (screen.getByRole('combobox', { name: 'Ver como' }) as HTMLSelectElement).value;

  test('a solo game with an AI game master and a seat of one’s own opens as the party, never as the master', async () => {
    const world = await table('gm');
    await sitDown(world);
    open(world);
    await board();
    expect(looking()).toBe('party');
    expect(world.gateway.views.map(({ viewer }) => viewer)).toStrictEqual(['party']);
  });

  test('a game run by a person, with or without an AI copilot, opens as the master even with a seat', async () => {
    for (const mode of ['humano', 'copiloto'] as const) {
      const world = await table('gm');
      await sitDown(world);
      await runBy(world, mode);
      open(world);
      await board();
      expect(looking()).toBe('gm');
      expect(world.gateway.views.map(({ viewer }) => viewer)).toStrictEqual(['gm']);
      cleanup();
    }
  });

  test('an AI game master with no seat of one’s own opens as the master', async () => {
    const world = await table('gm');
    open(world);
    await board();
    expect(looking()).toBe('gm');
  });

  test('waits for the seats, so that the table is never asked as the master first', async () => {
    const world = await table('gm');
    await sitDown(world);
    const list = world.seats.list.bind(world.seats);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    open(world, {
      seats: {
        ...world.seats,
        list: async (id: string) => {
          await gate;
          return list(id);
        },
      },
    });
    expect(await screen.findByText('Abriendo el tablero…')).toBeTruthy();
    expect(world.gateway.views).toHaveLength(0);
    release();
    await board();
    expect(world.gateway.views.map(({ viewer }) => viewer)).toStrictEqual(['party']);
  });

  test('a table whose seats cannot be read opens as the master', async () => {
    const world = await table('gm');
    open(world, { seats: { ...world.seats, list: async () => ({ ok: false, error: 'network' }) } });
    await board();
    expect(looking()).toBe('gm');
  });

  test('what the person chooses afterwards is respected, also when the board is read again', async () => {
    const events = createFakeTableEvents();
    const world = await table('gm');
    await sitDown(world);
    open(world, { tableEvents: events });
    await board();
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), {
      target: { value: 'gm' },
    });
    await waitFor(() => expect(world.gateway.views.at(-1)?.viewer).toBe('gm'));
    (
      world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>
    ).store.board.version += 1;
    act(() => events.emit(world.campaignId, { kind: 'board', boardId: A, version: 99 }));
    await waitFor(() =>
      expect(world.gateway.views.filter(({ viewer }) => viewer === 'gm').length).toBeGreaterThan(1),
    );
    expect(looking()).toBe('gm');
  });

  test('a player opens as the party', async () => {
    const world = await table('player');
    open(world);
    await board();
    await waitFor(() =>
      expect(world.gateway.views.map(({ viewer }) => viewer)).toStrictEqual(['party']),
    );
  });
});

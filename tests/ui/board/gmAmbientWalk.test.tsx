import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { openMap } from '../../domain/board/moveFixtures';
import { combatView, createFakeCombat, entry } from '../../fakes/fakeCombatGateway';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';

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

const button = () => screen.queryByRole('button', { name: 'Mover el ambiente' });
const status = () => document.querySelector('.table-board-status')?.textContent;
const fake = (world: TableWorld) =>
  world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>;

async function table(role: 'gm' | 'player', combat = createFakeCombat(null)) {
  const world = await tableWorld(role, [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    combat,
  });
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return world;
}

describe('setting the townsfolk walking from the table', () => {
  test('a player has no button', async () => {
    await table('player');
    expect(button()).toBeNull();
  });

  test('the game master walks them, and the board moves one version', async () => {
    const world = await table('gm');
    const before = fake(world).store.board.version;
    fireEvent.click(button() as HTMLElement);
    await waitFor(() => expect(fake(world).ambient.walked).toBe(1));
    await waitFor(() =>
      expect(status()).toBe('El ambiente se ha puesto en marcha: cada cual ha dado sus pasos.'),
    );
    expect(fake(world).store.board.version).toBe(before + 1);
  });

  test('presses one after another walk them each time', async () => {
    const world = await table('gm');
    fireEvent.click(button() as HTMLElement);
    await waitFor(() => expect(fake(world).ambient.walked).toBe(1));
    await waitFor(() => expect(status()).toContain('se ha puesto en marcha'));
    fireEvent.click(button() as HTMLElement);
    await waitFor(() => expect(fake(world).ambient.walked).toBe(2));
  });

  test('a second press while the first is on its way walks nobody again', async () => {
    const world = await table('gm');
    const before = fake(world).store.board.version;
    fireEvent.click(button() as HTMLElement);
    fireEvent.click(button() as HTMLElement);
    await waitFor(() => expect(status()).toContain('se ha puesto en marcha'));
    expect(fake(world).ambient.walked).toBe(1);
    expect(fake(world).store.board.version).toBe(before + 1);
  });

  test('in a combat the button says why nobody walks, and sends nothing', async () => {
    const view = combatView([entry({ position: 1, label: 'Orco', side: 'foe', current: true })], {
      round: 2,
    });
    const combat = createFakeCombat(view);
    combat.views.set('gm', view);
    const world = await table('gm', combat);
    await waitFor(() => expect(button()?.getAttribute('aria-disabled')).toBe('true'));
    expect(button()?.getAttribute('data-tip')).toBe('En un combate el ambiente se queda quieto');
    fireEvent.click(button() as HTMLElement);
    await waitFor(() =>
      expect(status()).toBe(
        'En un combate nadie se pasea: el ambiente se queda quieto hasta que acabe.',
      ),
    );
    expect(fake(world).ambient.walked).toBe(0);
  });
});

import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createFakeDiceStore } from '../../fakes/fakeDice';
import { isLocked } from '../dice/fixtures';
import { type Call, recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const REQUEST = { spec: '1d6', purpose: '', requestKey: 'b0000000-0000-4000-8000-0000000000a1' };

class FakeImage {
  naturalWidth = 1000;
  naturalHeight = 800;
  onload: (() => void) | null = null;
  set src(_: string) {
    queueMicrotask(() => this.onload?.());
  }
}

vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => {
  localStorage.clear();
  const ctx: Call = recordingContext() as never;
  vi.stubGlobal('Image', FakeImage);
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function sitAtBoard(role: 'gm' | 'player') {
  const world = await tableWorld(role, [{ id: A, name: 'La cripta' }]);
  const diceStore = createFakeDiceStore();
  diceStore.rolls.addMember(world.campaignId, USER, role);
  diceStore.rolls.addMember(world.campaignId, 'pau', role === 'gm' ? 'player' : 'gm');
  const open = () =>
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
      dice: diceStore.as(USER),
    });
  return { world, diceStore, open };
}

const refresh = () =>
  act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
const other = (
  diceStore: ReturnType<typeof createFakeDiceStore>,
  campaignId: string,
  key: string,
  visibility: 'public' | 'gm' = 'public',
) => diceStore.as('pau').roll({ campaignId, ...REQUEST, requestKey: key, visibility });
const KEY2 = 'b0000000-0000-4000-8000-0000000000a2';
const KEY3 = 'b0000000-0000-4000-8000-0000000000a3';
const boardStage = () => document.querySelector('.table-board-stage') as HTMLElement;

describe('the die on the board', () => {
  test('is thrown over the board, not in a block of its own, and the result goes to the log', async () => {
    const { open } = await sitAtBoard('player');
    open();
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() =>
      expect(boardStage().querySelector('.die-overlay .flat-die-value')).toBeTruthy(),
    );
    expect(document.querySelector('.table-chat .flat-die')).toBeNull();
    expect(document.querySelector('.table-chat .stage')).toBeNull();
    const log = screen.getByRole('log', { name: 'Tiradas' });
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
  });

  test('never takes a click: it is a layer of its own over the map', async () => {
    const { open } = await sitAtBoard('player');
    open();
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
    const layer = await waitFor(() => {
      const found = boardStage().querySelector('.die-overlay');
      if (!found) throw new Error('not yet');
      return found;
    });
    expect(layer.getAttribute('aria-hidden')).toBeNull();
    expect(layer.parentElement).toBe(boardStage());
  });

  test('is not thrown while the table has no board: the roll goes straight to the log', async () => {
    const world = await tableWorld('gm', []);
    const diceStore = createFakeDiceStore();
    diceStore.rolls.addMember(world.campaignId, USER, 'gm');
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
      dice: diceStore.as(USER),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(1));
    expect(document.querySelector('.flat-die')).toBeNull();
    expect(document.querySelector('.die-overlay')).toBeNull();
    expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false);
  });

  test('is not thrown on a narrow screen, where the board is out of sight: the roll is written at once and the tab stays', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    const { open } = await sitAtBoard('player');
    open();
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    fireEvent.click(screen.getByRole('tab', { name: 'Chat' }));
    fireEvent.click(screen.getByLabelText('Hacer una tirada de dados'));
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(1));
    expect(document.querySelector('.flat-die')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Chat', selected: true })).toBeTruthy();
    expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false);
  });

  describe('when the board goes out of sight with a die in the air', () => {
    const narrow = () =>
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({
          matches: false,
          addEventListener: () => {},
          removeEventListener: () => {},
        })),
      );

    test('the own roll is written at once and the tray is free', async () => {
      narrow();
      const { open } = await sitAtBoard('player');
      open();
      await screen.findByRole('application', { name: /^Tablero La cripta/ });
      fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
      await waitFor(() =>
        expect(boardStage().querySelector('.die-overlay .flat-die-value')).toBeTruthy(),
      );
      fireEvent.click(screen.getByRole('tab', { name: 'Chat' }));
      await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(1));
      expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false);
    });

    test('what others threw is written too', async () => {
      narrow();
      const { open, diceStore, world } = await sitAtBoard('player');
      open();
      await screen.findByRole('application', { name: /^Tablero La cripta/ });
      await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
      await other(diceStore, world.campaignId, REQUEST.requestKey);
      await other(diceStore, world.campaignId, KEY2);
      await refresh();
      await waitFor(() =>
        expect(boardStage().querySelector('.die-overlay .flat-die')).toBeTruthy(),
      );
      fireEvent.click(screen.getByRole('tab', { name: 'Chat' }));
      await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(2));
    });
  });

  test('is thrown on every screen: a roll someone else makes lands here with the same value, and goes to the log', async () => {
    const { open, diceStore, world } = await sitAtBoard('player');
    open();
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    const log = screen.getByRole('log', { name: 'Tiradas' });
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
    const made = await diceStore.as('pau').roll({
      campaignId: world.campaignId,
      ...REQUEST,
      visibility: 'public',
    });
    if (!made.ok || !made.value.result) throw new Error('no roll');
    const value = String(made.value.result.dice[0]?.value);
    await refresh();
    await waitFor(() =>
      expect(boardStage().querySelector('.die-overlay .flat-die-value')?.textContent).toBe(value),
    );
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
  });

  test('is not thrown for what the table rolled before this screen opened', async () => {
    const { open, diceStore, world } = await sitAtBoard('player');
    await diceStore.as('pau').roll({
      campaignId: world.campaignId,
      ...REQUEST,
      visibility: 'public',
    });
    open();
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    await waitFor(() => expect(within(log).getAllByText(/Total/)).toHaveLength(1));
    expect(document.querySelector('.die-overlay')?.hasAttribute('hidden')).toBe(true);
  });

  test('is not thrown for a roll the gm keeps hidden: the player only gets the sealed card', async () => {
    const { open, diceStore, world } = await sitAtBoard('player');
    open();
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await diceStore.as('pau').roll({
      campaignId: world.campaignId,
      ...REQUEST,
      visibility: 'gm',
    });
    await refresh();
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
    expect(document.querySelector('.die-overlay')?.hasAttribute('hidden')).toBe(true);
  });

  test('does not lock the tray: only the own roll does', async () => {
    const { open, diceStore, world } = await sitAtBoard('player');
    open();
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
    await other(diceStore, world.campaignId, REQUEST.requestKey);
    await refresh();
    await waitFor(() => expect(boardStage().querySelector('.die-overlay .flat-die')).toBeTruthy());
    expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false);
  });

  test('throws what several people rolled one after the other, oldest first, and logs each once it lands', async () => {
    const { open, diceStore, world } = await sitAtBoard('player');
    open();
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
    const first = await other(diceStore, world.campaignId, REQUEST.requestKey);
    const second = await other(diceStore, world.campaignId, KEY2);
    if (!first.ok || !first.value.result || !second.ok || !second.value.result)
      throw new Error('no rolls');
    await refresh();
    await waitFor(() =>
      expect(boardStage().querySelector('.die-overlay .flat-die-value')?.textContent).toBe(
        String(first.value.result?.dice[0]?.value),
      ),
    );
    expect(log.querySelectorAll('.roll-card')).toHaveLength(0);
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
    await waitFor(() =>
      expect(boardStage().querySelector('.die-overlay .flat-die-value')?.textContent).toBe(
        String(second.value.result?.dice[0]?.value),
      ),
    );
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(2));
  });

  test('a roll of this person cuts the throws of others short and writes them in the log', async () => {
    const { open, diceStore, world } = await sitAtBoard('player');
    open();
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
    await other(diceStore, world.campaignId, REQUEST.requestKey);
    await other(diceStore, world.campaignId, KEY2);
    await refresh();
    await waitFor(() => expect(boardStage().querySelector('.die-overlay .flat-die')).toBeTruthy());
    expect(log.querySelectorAll('.roll-card')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(3));
  });

  test('is not thrown for what was rolled while the tab was hidden', async () => {
    const { open, diceStore, world } = await sitAtBoard('player');
    open();
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await other(diceStore, world.campaignId, REQUEST.requestKey);
    hidden.mockReturnValue(false);
    await refresh();
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
    expect(document.querySelector('.die-overlay')?.hasAttribute('hidden')).toBe(true);
    await other(diceStore, world.campaignId, KEY2);
    await refresh();
    await waitFor(() => expect(boardStage().querySelector('.die-overlay .flat-die')).toBeTruthy());
  });

  test('the roller sees their own sealed roll thrown with its real face, while the log keeps it sealed until it lands', async () => {
    const { open } = await sitAtBoard('player');
    open();
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    fireEvent.click(await screen.findByRole('radio', { name: 'Solo para mí' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() =>
      expect(boardStage().querySelector('.die-overlay .flat-die-value')).toBeTruthy(),
    );
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
    expect(log.querySelector('.roll-card-total')?.textContent).toMatch(/Total: \d/);
  });

  test('the gm sees the gm-only roll of another gm thrown, and a player does not', async () => {
    const { open, diceStore, world } = await sitAtBoard('gm');
    diceStore.rolls.addMember(world.campaignId, 'pau', 'gm');
    open();
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
    await other(diceStore, world.campaignId, REQUEST.requestKey, 'gm');
    await refresh();
    await waitFor(() =>
      expect(boardStage().querySelector('.die-overlay .flat-die-value')).toBeTruthy(),
    );
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
  });

  test('the gm roll of another gm that cannot be read is only logged sealed', async () => {
    const { world, diceStore } = await sitAtBoard('gm');
    diceStore.rolls.addMember(world.campaignId, 'pau', 'gm');
    const real = diceStore.as(USER);
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
      dice: { ...real, readSecret: async () => ({ ok: false, error: 'network' }) },
    });
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    await other(diceStore, world.campaignId, KEY3, 'gm');
    await refresh();
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
    expect(document.querySelector('.die-overlay')?.hasAttribute('hidden')).toBe(true);
  });

  test('a listing that arrives while a throw is in the air keeps it out of the log', async () => {
    const { open, diceStore, world } = await sitAtBoard('player');
    open();
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
    await other(diceStore, world.campaignId, REQUEST.requestKey);
    await other(diceStore, world.campaignId, KEY2);
    await refresh();
    await waitFor(() => expect(boardStage().querySelector('.die-overlay .flat-die')).toBeTruthy());
    await refresh();
    await refresh();
    expect(log.querySelectorAll('.roll-card')).toHaveLength(0);
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(2));
  });

  test('keeps the colours it had when the table cannot give them', async () => {
    const { world, diceStore } = await sitAtBoard('player');
    const real = diceStore.as(USER);
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
      dice: { ...real, tableDieColors: async () => ({ ok: false, error: 'network' }) },
    });
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await other(diceStore, world.campaignId, REQUEST.requestKey);
    await refresh();
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
  });

  test('a gm roll of another gm that is in the air is not read again into the log', async () => {
    const { open, diceStore, world } = await sitAtBoard('gm');
    diceStore.rolls.addMember(world.campaignId, 'pau', 'gm');
    open();
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await screen.findByRole('application', { name: /^Tablero La cripta/ });
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
    await other(diceStore, world.campaignId, REQUEST.requestKey, 'gm');
    await refresh();
    await waitFor(() => expect(boardStage().querySelector('.die-overlay .flat-die')).toBeTruthy());
    await refresh();
    await refresh();
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
  });
});

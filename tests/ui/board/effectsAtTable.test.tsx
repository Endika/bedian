import { act, cleanup, fireEvent, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createFakeGameLog } from '../../fakes/fakeGameLog';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { type Call, recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ALDARA = 'a0000000-0000-4000-8000-0000000000a1';
const ORCO = 'a0000000-0000-4000-8000-0000000000f1';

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
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal('Image', FakeImage);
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
  Reflect.deleteProperty(document, 'hidden');
});

const orco = { token_id: ORCO, name: 'Orco' };
const aldara = { token_id: ALDARA, name: 'Aldara' };

async function table(role: 'gm' | 'player') {
  const world: TableWorld = await tableWorld(role, [{ id: A, name: 'La cripta' }]);
  const gameLog = createFakeGameLog();
  gameLog.seat(world.campaignId, USER, role);
  const tableEvents = createFakeTableEvents();
  const append = (kind: string, body: object, visibility: 'all' | 'gm') =>
    gameLog.store.append({
      campaignId: world.campaignId,
      visibility,
      audienceUserId: null,
      requestKey: null,
      actor: { kind: 'ai_gm' },
      kind,
      body,
    } as never);
  const attack = async (rollId: string, visibility: 'all' | 'gm' = 'all') => {
    await append(
      'combat_roll',
      {
        roll_id: rollId,
        what: 'attack',
        who: aldara,
        spec: '1d20+5',
        total: 17,
        target: orco,
        outcome: 'hit',
        range: 'ranged',
      },
      visibility,
    );
    await append('combat_effect', { what: 'damage', who: orco, by: aldara, amount: 5 }, visibility);
  };
  const mount = () =>
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
      gameLog: gameLog.as(USER),
      tableEvents,
    });
  const heard = () =>
    act(async () => {
      tableEvents.emit(world.campaignId, { kind: 'events' });
      await vi.advanceTimersByTimeAsync(300);
    });
  const opened = async () => {
    mount();
    await screen.findByRole('application');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
  };
  return { attack, heard, opened, tableEvents };
}

const scenes = () => document.querySelectorAll('.effect-layer .fx-scene').length;
const later = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('the arrows and blows at the table', () => {
  test('a shot is seen on the board when a line of the fight arrives, and goes away', async () => {
    const t = await table('player');
    await t.opened();
    expect(scenes()).toBe(0);
    await t.attack('roll-1');
    await t.heard();
    expect(scenes()).toBe(1);
    expect(document.querySelector('.effect-layer')?.getAttribute('aria-hidden')).toBe('true');
    expect(document.querySelector('.fx-number')?.textContent).toBe('−5');
    await later(3000);
    expect(document.querySelectorAll('.effect-layer .fx-scene')).toHaveLength(0);
  });

  test('the history of the table is not played when the person sits down', async () => {
    const t = await table('player');
    await t.attack('roll-0');
    await t.opened();
    await t.heard();
    await later(500);
    expect(document.querySelectorAll('.effect-layer .fx-scene')).toHaveLength(0);
  });

  test('what happened while the page was hidden is not played when it comes back', async () => {
    const t = await table('player');
    await t.opened();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    await t.attack('roll-2');
    await t.heard();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    await t.heard();
    await later(500);
    expect(document.querySelectorAll('.effect-layer .fx-scene')).toHaveLength(0);
  });

  test('a line for the master alone is drawn from the master place and not as the party', async () => {
    const t = await table('gm');
    await t.opened();
    await t.attack('roll-3', 'gm');
    await t.heard();
    expect(document.querySelectorAll('.effect-layer .fx-scene')).toHaveLength(1);
    await later(3000);
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), {
      target: { value: 'party' },
    });
    await later(500);
    await t.attack('roll-4', 'gm');
    await t.heard();
    await later(500);
    expect(document.querySelectorAll('.effect-layer .fx-scene')).toHaveLength(0);
  });
});

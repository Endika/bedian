import { act, cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Services } from '../../../src/application/services';
import { GRACE_MS, jitterOf } from '../../../src/application/table/turnDriver';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { TURN_ERROR, type TurnView, useTurn } from '../../../src/ui/table/useTurn';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { createFakeTurn, type FakeTurn, turnState } from '../../fakes/fakeTurn';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const ME = 'me';
const JITTER = jitterOf(0.5);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function mount(turn: FakeTurn, user = ME) {
  const tableEvents = createFakeTableEvents();
  const seen: { view: TurnView | null } = { view: null };
  function Probe() {
    seen.view = useTurn(CAMPAIGN, user, () => 0.5);
    return null;
  }
  const view = render(
    <ServicesProvider services={{ turn, tableEvents } as unknown as Services}>
      <Probe />
    </ServicesProvider>,
  );
  return { seen, tableEvents, view };
}

const reads = (turn: FakeTurn) => turn.calls.filter((call) => call === 'read').length;
const advances = (turn: FakeTurn) => turn.calls.filter((call) => call === 'advance').length;
const mine = { phase: 'gm', gmStep: 'ai', openedBy: ME } as const;
const settle = () => act(async () => {});

describe('reading the round', () => {
  test('shows where the round stands, and a table with the players is left alone', async () => {
    const turn = createFakeTurn(turnState({ round: 4, lastError: 'timeout' }));
    const { seen } = mount(turn);
    await waitFor(() => expect(seen.view?.state.round).toBe(4));
    expect(seen.view?.aiAvailable).toBe(true);
    expect(advances(turn)).toBe(0);
  });

  test('reads again when the table says the round moved, and not for other notices', async () => {
    const turn = createFakeTurn();
    const { tableEvents } = mount(turn);
    await waitFor(() => expect(tableEvents.watching(CAMPAIGN)).toBe(1));
    await settle();
    const before = reads(turn);
    tableEvents.emit(CAMPAIGN, { kind: 'seats' });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(reads(turn)).toBe(before);
    turn.state = turnState({ round: 9 });
    tableEvents.emit(CAMPAIGN, { kind: 'turn' });
    await waitFor(() => expect(reads(turn)).toBe(before + 1));
  });
});

describe('who opened the round', () => {
  test('pushes it on at once, and again while the server says to run', async () => {
    const turn = createFakeTurn(turnState(mine));
    turn.answers = [
      { ran: 'gm', next: 'run' },
      { ran: 'companion', next: 'run' },
      { ran: 'companion', next: 'idle' },
    ];
    turn.onAdvance = () => {
      if (advances(turn) === 3) turn.state = turnState({ round: 1 });
    };
    mount(turn);
    await waitFor(() => expect(advances(turn)).toBe(3));
    await settle();
    expect(turn.calls).toStrictEqual([
      'read',
      'advance',
      'read',
      'advance',
      'read',
      'advance',
      'read',
    ]);
  });

  test('stops when nothing was done, so a round nobody can run is not asked for in a loop', async () => {
    const turn = createFakeTurn(turnState(mine));
    mount(turn);
    await waitFor(() => expect(advances(turn)).toBe(1));
    await settle();
    expect(advances(turn)).toBe(1);
  });
});

describe('a screen that did not open the round', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
  });

  test('watches, and steps in once the round has waited too long, after the jitter', async () => {
    const turn = createFakeTurn(turnState({ ...mine, openedBy: 'other', updatedAt: Date.now() }));
    mount(turn, ME);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GRACE_MS + JITTER - 1);
    });
    expect(advances(turn)).toBe(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(advances(turn)).toBe(1);
  });

  test('does not step in if the round moved on while it waited', async () => {
    const turn = createFakeTurn(turnState({ ...mine, openedBy: 'other', updatedAt: Date.now() }));
    const { tableEvents } = mount(turn, ME);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GRACE_MS);
    });
    turn.state = turnState({ round: 1 });
    await act(async () => {
      tableEvents.emit(CAMPAIGN, { kind: 'turn' });
      await vi.advanceTimersByTimeAsync(200);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GRACE_MS * 2);
    });
    expect(advances(turn)).toBe(0);
  });

  test('asks the round again at its own pace when no notice arrives', async () => {
    const turn = createFakeTurn(turnState());
    mount(turn, ME);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(reads(turn)).toBeGreaterThan(1);
  });
});

describe('no AI here', () => {
  test('is known once the server fails the step as not configured, and the AI is never asked for again', async () => {
    const turn = createFakeTurn(turnState({ lastError: 'not_configured' }));
    const { seen, tableEvents } = mount(turn);
    await waitFor(() => expect(seen.view?.aiAvailable).toBe(false));
    turn.state = turnState({ ...mine, round: 2 });
    tableEvents.emit(CAMPAIGN, { kind: 'turn' });
    await waitFor(() => expect(seen.view?.state.round).toBe(2));
    await settle();
    expect(seen.view?.aiAvailable).toBe(false);
    expect(advances(turn)).toBe(0);
  });
});

describe('the buttons of the banner', () => {
  test('retry asks the table to try again, then looks at the round', async () => {
    const turn = createFakeTurn(turnState({ lastError: 'timeout' }));
    const { seen } = mount(turn);
    await waitFor(() => expect(seen.view?.state.lastError).toBe('timeout'));
    turn.state = turnState({ ...mine, round: 1 });
    await act(async () => {
      await seen.view?.retry();
    });
    expect(turn.calls).toContain('retry');
    expect(seen.view?.state.round).toBe(1);
    expect(seen.view?.error).toBeNull();
    expect(seen.view?.busy).toBe(false);
  });

  test.each([
    ['retry', (view: TurnView) => view.retry()],
    ['ending the answer', (view: TurnView) => view.endAnswer()],
  ])(
    '%s asks for the step at once, in a screen that did not open the round',
    async (_name, press) => {
      const turn = createFakeTurn(turnState({ phase: 'gm', gmStep: 'person', round: 5 }));
      const { seen } = mount(turn);
      await waitFor(() => expect(seen.view?.state.round).toBe(5));
      turn.state = turnState({ phase: 'gm', gmStep: 'ai', round: 6, updatedAt: Date.now() });
      await act(async () => {
        await press(seen.view as TurnView);
      });
      expect(advances(turn)).toBe(1);
    },
  );

  test('pushing on asks for the step at once even when the round was opened by nobody', async () => {
    const turn = createFakeTurn(turnState({ phase: 'gm', gmStep: 'ai', updatedAt: Date.now() }));
    const { seen } = mount(turn);
    await settle();
    expect(advances(turn)).toBe(0);
    await act(async () => {
      await seen.view?.pushOn();
    });
    expect(advances(turn)).toBe(1);
  });

  test('ending the answer says the round it is for', async () => {
    const turn = createFakeTurn(turnState({ phase: 'gm', gmStep: 'person', round: 5 }));
    const { seen } = mount(turn);
    await waitFor(() => expect(seen.view?.state.round).toBe(5));
    await act(async () => {
      await seen.view?.endAnswer();
    });
    expect(turn.calls).toContain('end:5');
  });

  test('says when it could not be done, and clears it on the next try', async () => {
    const turn = createFakeTurn(turnState({ lastError: 'timeout' }));
    const { seen } = mount(turn);
    await waitFor(() => expect(seen.view?.state.lastError).toBe('timeout'));
    turn.failure = 'network';
    await act(async () => {
      await seen.view?.retry();
    });
    expect(seen.view?.error).toBe(TURN_ERROR);
    turn.failure = null;
    await act(async () => {
      await seen.view?.retry();
    });
    expect(seen.view?.error).toBeNull();
  });
});

describe('a combat with no player on its feet', () => {
  const ask = { ran: 'none', next: 'ask' } as const;
  const asked = async () => {
    const turn = createFakeTurn(turnState(mine));
    turn.answers = [ask];
    const mounted = mount(turn);
    await waitFor(() => expect(mounted.seen.view?.asking).toBe(true));
    return { turn, ...mounted };
  };

  test('waits for the person, and asks the server no more meanwhile', async () => {
    const { turn, tableEvents } = await asked();
    const before = reads(turn);
    tableEvents.emit(CAMPAIGN, { kind: 'turn' });
    await waitFor(() => expect(reads(turn)).toBeGreaterThan(before));
    await settle();
    expect(advances(turn)).toBe(1);
  });

  test('goes on, step after step, until the table is with the players again', async () => {
    const { turn, seen, tableEvents } = await asked();
    turn.answers = [
      { ran: 'gm', next: 'run' },
      { ran: 'gm', next: 'idle' },
    ];
    turn.onAdvance = () => {
      const steps = turn.calls.filter((call) => call === 'advance:on').length;
      turn.state = steps < 2 ? turnState({ ...mine, round: 1 }) : turnState({ round: 2 });
    };
    await act(async () => {
      await seen.view?.goOn();
    });
    expect(turn.calls.filter((call) => call.startsWith('advance'))).toStrictEqual([
      'advance',
      'advance:on',
      'advance:on',
    ]);
    expect(seen.view?.asking).toBe(false);
    turn.onAdvance = null;
    turn.answers = [ask];
    turn.state = turnState({ ...mine, round: 3 });
    tableEvents.emit(CAMPAIGN, { kind: 'turn' });
    await waitFor(() => expect(seen.view?.asking).toBe(true));
  });

  test('has nothing to ask once the combat is over', async () => {
    const { turn, seen, tableEvents } = await asked();
    turn.state = turnState();
    tableEvents.emit(CAMPAIGN, { kind: 'turn' });
    await waitFor(() => expect(seen.view?.asking).toBe(false));
  });
});

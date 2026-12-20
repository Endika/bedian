import { act, cleanup, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type GameEvent, NEWER_LIMIT } from '../../../src/application/gamelog/GameEvent';
import type { GameLogGateway } from '../../../src/application/gamelog/GameLogGateway';
import type { Services } from '../../../src/application/services';
import { GATHER_MS } from '../../../src/application/table/liveRefresh';
import { useGameLog } from '../../../src/ui/chat/useGameLog';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { said } from '../../application/effects/lines';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

const CAMPAIGN = 'c1';

function Probe() {
  const log = useGameLog(CAMPAIGN);
  return (
    <>
      <output data-testid="events">{log.events.map(({ seq }) => seq).join(',')}</output>
      <output data-testid="fresh">{log.fresh.map(({ seq }) => seq).join(',')}</output>
      <button type="button" onClick={() => log.refresh()}>
        refresh
      </button>
    </>
  );
}

type Record = {
  rows: GameEvent[];
  fail: boolean;
  newerCalls: number;
};

function world(...history: number[]) {
  const record: Record = { rows: history.map((seq) => said({ seq })), fail: false, newerCalls: 0 };
  const newest = () => record.rows.at(-1)?.seq ?? null;
  const gameLog = {
    latest: async () => ({
      ok: true,
      value: { events: [...record.rows], older: null, newest: newest() },
    }),
    newer: async (_: string, after: number) => {
      record.newerCalls += 1;
      if (record.fail) return { ok: false, error: 'network' };
      const events = record.rows.filter((row) => row.seq > after).slice(0, NEWER_LIMIT);
      return { ok: true, value: { events, newest: events.at(-1)?.seq ?? after } };
    },
  } as unknown as GameLogGateway;
  const events = createFakeTableEvents();
  const services = { gameLog, tableEvents: events } as unknown as Services;
  const view = render(
    <ServicesProvider services={services}>
      <Probe />
    </ServicesProvider>,
  );
  const add = (...seqs: number[]) => record.rows.push(...seqs.map((seq) => said({ seq })));
  const settle = () =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
  const arrive = async () => {
    events.emit(CAMPAIGN, { kind: 'events' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GATHER_MS + 1);
    });
  };
  return { record, events, view, add, settle, arrive };
}

const text = (id: string) => screen.getByTestId(id).textContent;

const setHidden = (hidden: boolean) =>
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });

const hide = () => {
  setHidden(true);
  document.dispatchEvent(new Event('visibilitychange'));
};
const show = async () => {
  setHidden(false);
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'hidden');
});

describe('the events that arrive live', () => {
  test('the history of the first listing is not live', async () => {
    const w = world(1, 2);
    await w.settle();
    expect(text('events')).toBe('1,2');
    expect(text('fresh')).toBe('');
  });

  test('what comes after is, once the table says so', async () => {
    const w = world(1);
    await w.settle();
    w.events.setLink(CAMPAIGN, 'live');
    w.add(2, 3);
    await w.arrive();
    expect(text('events')).toBe('1,2,3');
    expect(text('fresh')).toBe('2,3');
    w.add(4);
    await w.arrive();
    expect(text('fresh')).toBe('2,3,4');
  });

  test('is also what the screen finds when it asks on its own, with no connection', async () => {
    const w = world();
    await w.settle();
    w.add(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(text('fresh')).toBe('1');
  });

  test('a listing that brings nothing changes nothing', async () => {
    const w = world(1);
    await w.settle();
    w.events.setLink(CAMPAIGN, 'live');
    await w.arrive();
    expect(text('fresh')).toBe('');
  });

  test('nothing is live in what a page that was hidden finds on its return', async () => {
    const w = world(1);
    await w.settle();
    w.events.setLink(CAMPAIGN, 'live');
    hide();
    w.add(2);
    await show();
    await w.settle();
    expect(text('events')).toBe('1,2');
    expect(text('fresh')).toBe('');
    w.add(3);
    await w.arrive();
    expect(text('fresh')).toBe('3');
  });

  test('nothing is live in what a lost connection made it miss', async () => {
    const w = world(1);
    await w.settle();
    w.events.setLink(CAMPAIGN, 'live');
    await w.settle();
    w.events.setLink(CAMPAIGN, 'down');
    await w.settle();
    w.add(2);
    w.events.setLink(CAMPAIGN, 'live');
    await w.settle();
    await w.settle();
    expect(text('events')).toBe('1,2');
    expect(text('fresh')).toBe('');
    w.add(3);
    await w.arrive();
    expect(text('fresh')).toBe('3');
  });

  test('a listing that failed leaves the return of the page still to settle', async () => {
    const w = world(1);
    await w.settle();
    w.events.setLink(CAMPAIGN, 'live');
    hide();
    w.record.fail = true;
    await show();
    await w.settle();
    w.record.fail = false;
    w.add(2);
    await w.arrive();
    expect(text('events')).toBe('1,2');
    expect(text('fresh')).toBe('');
    w.add(3);
    await w.arrive();
    expect(text('fresh')).toBe('3');
  });

  test('a page that is hidden for a moment and ignored asks nothing', async () => {
    const w = world();
    await w.settle();
    const before = w.record.newerCalls;
    setHidden(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(w.record.newerCalls).toBe(before);
  });

  test('the page that is shown again without having been hidden loses nothing', async () => {
    const w = world();
    await w.settle();
    w.events.setLink(CAMPAIGN, 'live');
    document.dispatchEvent(new Event('visibilitychange'));
    w.add(1);
    await w.arrive();
    expect(text('fresh')).toBe('1');
  });
});

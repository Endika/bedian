import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createLiveRefresh, GATHER_MS } from '../../../src/application/table/liveRefresh';
import type { TableNotice } from '../../../src/application/table/TableEvents';

const rolls: TableNotice = { kind: 'rolls' };
const seats: TableNotice = { kind: 'seats' };

function setup(matters: (notice: TableNotice) => boolean = () => true, hidden = false) {
  const refresh = vi.fn();
  const cancelled = vi.fn();
  const started = vi.fn();
  const asked: TableNotice[] = [];
  const state = { hidden, matters };
  const live = createLiveRefresh({
    startTimer: (run, ms) => {
      started(ms);
      const timer = setTimeout(run, ms);
      return () => {
        cancelled();
        clearTimeout(timer);
      };
    },
    isHidden: () => state.hidden,
    matters: (notice) => {
      asked.push(notice);
      return state.matters(notice);
    },
    refresh,
  });
  return { live, refresh, cancelled, started, asked, state };
}

beforeEach(() => vi.useFakeTimers());

describe('notices', () => {
  test('ask once the gathering time is up, and not before', () => {
    const { live, refresh } = setup();
    live.notice(rolls);
    vi.advanceTimersByTime(GATHER_MS - 1);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('a hidden page hears nothing, and a shown one does', () => {
    const { live, refresh, state } = setup();
    state.hidden = true;
    live.notice(rolls);
    vi.advanceTimersByTime(GATHER_MS);
    expect(refresh).not.toHaveBeenCalled();
    state.hidden = false;
    live.notice(rolls);
    vi.advanceTimersByTime(GATHER_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('a burst that was heard before stopping is not carried to the next one', () => {
    const { live, refresh, cancelled } = setup();
    live.notice(rolls);
    live.stop();
    expect(cancelled).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(GATHER_MS * 2);
    expect(refresh).not.toHaveBeenCalled();
    live.notice(rolls);
    vi.advanceTimersByTime(GATHER_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('stopping with nothing waiting cancels nothing', () => {
    const { live, cancelled } = setup();
    live.stop();
    expect(cancelled).not.toHaveBeenCalled();
  });
});

describe('what is judged', () => {
  test('a burst is judged by the notices heard and nothing else, each burst on its own', () => {
    const { live, asked } = setup();
    live.notice(rolls);
    live.notice(seats);
    vi.advanceTimersByTime(GATHER_MS);
    expect(asked).toStrictEqual([rolls, seats, rolls]);
    asked.length = 0;
    live.notice(seats);
    vi.advanceTimersByTime(GATHER_MS);
    expect(asked).toStrictEqual([seats, seats]);
  });

  test('what was heard before stopping is not judged again by the next burst', () => {
    const { live, asked } = setup();
    live.notice(rolls);
    live.stop();
    asked.length = 0;
    live.notice(seats);
    vi.advanceTimersByTime(GATHER_MS);
    expect(asked).toStrictEqual([seats, seats]);
  });

  test('a notice heard while one is waiting does not start another wait', () => {
    const { live, started, cancelled } = setup();
    live.notice(rolls);
    live.notice(seats);
    expect(started).toHaveBeenCalledTimes(1);
    expect(started).toHaveBeenCalledWith(GATHER_MS);
    live.stop();
    expect(cancelled).toHaveBeenCalledTimes(1);
  });
});

describe('the link', () => {
  test('reads nothing when it first connects, whether or not it was down before', () => {
    const { live, refresh } = setup();
    live.link('down');
    live.link('live');
    expect(refresh).not.toHaveBeenCalled();
  });

  test('reads everything at once when a connection that was lost comes back', () => {
    const { live, refresh } = setup();
    live.link('live');
    live.link('down');
    expect(refresh).not.toHaveBeenCalled();
    live.link('live');
    expect(refresh).toHaveBeenCalledTimes(1);
    live.link('live');
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

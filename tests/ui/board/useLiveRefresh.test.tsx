import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Services } from '../../../src/application/services';
import { GATHER_MS } from '../../../src/application/table/liveRefresh';
import type { TableNotice } from '../../../src/application/table/TableEvents';
import { useLiveRefresh } from '../../../src/ui/board/useLiveRefresh';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

const rolls: TableNotice = { kind: 'rolls' };
const seats: TableNotice = { kind: 'seats' };
const isRolls = (notice: TableNotice) => notice.kind === 'rolls';

type ProbeProps = {
  campaignId?: string;
  matters?: (notice: TableNotice) => boolean;
  refresh: () => void;
};

function Probe({ campaignId = 'c1', matters = isRolls, refresh }: ProbeProps) {
  const link = useLiveRefresh(campaignId, matters, refresh);
  return <output>{link}</output>;
}

function mount(props: ProbeProps, events = createFakeTableEvents()) {
  const services = { tableEvents: events } as unknown as Services;
  const view = render(
    <ServicesProvider services={services}>
      <Probe {...props} />
    </ServicesProvider>,
  );
  const again = (next: ProbeProps) =>
    act(() =>
      view.rerender(
        <ServicesProvider services={services}>
          <Probe {...next} />
        </ServicesProvider>,
      ),
    );
  return { events, again, view };
}

const setHidden = (hidden: boolean) =>
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'hidden');
});

describe('refreshing on a notice', () => {
  test('asks again once the notices have been gathered, and not before', () => {
    const refresh = vi.fn();
    const { events } = mount({ refresh });
    events.emit('c1', rolls);
    vi.advanceTimersByTime(GATHER_MS - 1);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('a burst of notices is one request, and the next burst another', () => {
    const refresh = vi.fn();
    const { events } = mount({ refresh });
    for (let count = 0; count < 5; count += 1) {
      events.emit('c1', rolls);
      vi.advanceTimersByTime(GATHER_MS / 5);
    }
    vi.advanceTimersByTime(GATHER_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
    events.emit('c1', rolls);
    vi.advanceTimersByTime(GATHER_MS);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  test('a notice that does not matter asks for nothing', () => {
    const refresh = vi.fn();
    const { events } = mount({ refresh });
    events.emit('c1', seats);
    vi.advanceTimersByTime(GATHER_MS * 2);
    expect(refresh).not.toHaveBeenCalled();
  });

  test('a notice the screen has caught up with by the time is up asks for nothing', () => {
    const refresh = vi.fn();
    let known = 0;
    const matters = (notice: TableNotice) => notice.kind === 'board' && notice.version > known;
    const { events } = mount({ refresh, matters });
    events.emit('c1', { kind: 'board', boardId: 'b', version: 5 });
    known = 5;
    vi.advanceTimersByTime(GATHER_MS);
    expect(refresh).not.toHaveBeenCalled();
  });

  test('a notice that does not matter in the middle of a burst does not cancel it', () => {
    const refresh = vi.fn();
    const { events } = mount({ refresh });
    events.emit('c1', rolls);
    events.emit('c1', seats);
    vi.advanceTimersByTime(GATHER_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('uses the latest function and judgement it was given', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { events, again } = mount({ refresh: first });
    again({ refresh: second, matters: (notice) => notice.kind === 'seats' });
    events.emit('c1', seats);
    vi.advanceTimersByTime(GATHER_MS);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  test('hears only its own table', () => {
    const refresh = vi.fn();
    const { events } = mount({ refresh });
    events.emit('c2', rolls);
    vi.advanceTimersByTime(GATHER_MS);
    expect(refresh).not.toHaveBeenCalled();
  });

  test('a hidden page hears nothing, a shown one hears again', () => {
    const refresh = vi.fn();
    const { events } = mount({ refresh });
    setHidden(true);
    events.emit('c1', rolls);
    vi.advanceTimersByTime(GATHER_MS);
    expect(refresh).not.toHaveBeenCalled();
    setHidden(false);
    events.emit('c1', rolls);
    vi.advanceTimersByTime(GATHER_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe('watching', () => {
  test('watches while it is on screen and stops when it leaves', () => {
    const { events, view } = mount({ refresh: vi.fn() });
    expect(events.watching('c1')).toBe(1);
    act(() => view.unmount());
    expect(events.watching('c1')).toBe(0);
  });

  test('leaving cancels the request that was waiting', () => {
    const refresh = vi.fn();
    const { events, view } = mount({ refresh });
    events.emit('c1', rolls);
    act(() => view.unmount());
    act(() => void vi.advanceTimersByTime(GATHER_MS * 2));
    expect(refresh).not.toHaveBeenCalled();
  });

  test('moves to the new table when the campaign changes', () => {
    const { events, again } = mount({ refresh: vi.fn() });
    again({ campaignId: 'c2', refresh: vi.fn() });
    expect(events.watching('c1')).toBe(0);
    expect(events.watching('c2')).toBe(1);
  });
});

describe('the connection', () => {
  const link = () => document.querySelector('output')?.textContent;

  test('is down until the table says it is live, and goes down again when it is lost', () => {
    const { events } = mount({ refresh: vi.fn() });
    expect(link()).toBe('down');
    act(() => events.setLink('c1', 'live'));
    expect(link()).toBe('live');
    act(() => events.setLink('c1', 'down'));
    expect(link()).toBe('down');
  });

  test('reads everything at once when a lost connection comes back, and not when it first connects', () => {
    const refresh = vi.fn();
    const { events } = mount({ refresh });
    act(() => events.setLink('c1', 'live'));
    expect(refresh).not.toHaveBeenCalled();
    act(() => events.setLink('c1', 'down'));
    expect(refresh).not.toHaveBeenCalled();
    act(() => events.setLink('c1', 'live'));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('reads nothing for what it already was when the screen came to it', () => {
    const refresh = vi.fn();
    const events = createFakeTableEvents();
    events.setLink('c1', 'live');
    mount({ refresh }, events);
    expect(link()).toBe('live');
    expect(refresh).not.toHaveBeenCalled();
  });
});

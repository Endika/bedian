import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useRefreshWhileVisible } from '../../../src/ui/board/useRefreshWhileVisible';

function Probe({ refresh, every = 1000 }: { refresh: () => void; every?: number }) {
  useRefreshWhileVisible(refresh, every);
  return null;
}

const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'hidden');
});

describe('refreshing while visible', () => {
  test('calls on the beat and not before', () => {
    const refresh = vi.fn();
    render(<Probe refresh={refresh} />);
    vi.advanceTimersByTime(999);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  test('calls the latest function it was given', () => {
    const first = vi.fn();
    const second = vi.fn();
    const view = render(<Probe refresh={first} />);
    view.rerender(<Probe refresh={second} />);
    vi.advanceTimersByTime(1000);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  test('starts the clock over when the page comes back, calling at once', () => {
    const refresh = vi.fn();
    render(<Probe refresh={refresh} />);
    vi.advanceTimersByTime(600);
    act(() => setHidden(true));
    vi.advanceTimersByTime(5000);
    expect(refresh).not.toHaveBeenCalled();
    act(() => setHidden(false));
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(999);
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  test('a visible event while it is already running does not start a second clock', () => {
    const refresh = vi.fn();
    render(<Probe refresh={refresh} />);
    act(() => setHidden(false));
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  test('a page that starts hidden waits to be seen', () => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    const refresh = vi.fn();
    render(<Probe refresh={refresh} />);
    vi.advanceTimersByTime(5000);
    expect(refresh).not.toHaveBeenCalled();
    act(() => setHidden(false));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('stops for good when the page is left', () => {
    const refresh = vi.fn();
    const view = render(<Probe refresh={refresh} />);
    view.unmount();
    vi.advanceTimersByTime(5000);
    act(() => setHidden(false));
    expect(refresh).not.toHaveBeenCalled();
  });

  test('a different beat starts a new clock', () => {
    const refresh = vi.fn();
    const view = render(<Probe refresh={refresh} every={1000} />);
    view.rerender(<Probe refresh={refresh} every={300} />);
    vi.advanceTimersByTime(900);
    expect(refresh).toHaveBeenCalledTimes(3);
  });
});

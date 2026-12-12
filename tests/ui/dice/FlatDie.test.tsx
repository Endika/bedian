import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { FLAT_SETTLE_MS, FlatDie } from '../../../src/ui/dice/FlatDie';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('shows the kind and the number, hidden from the screen reader', () => {
  const { container } = render(<FlatDie sides={20} label="17" />);
  const die = container.querySelector('.flat-die');
  expect(die?.getAttribute('aria-hidden')).toBe('true');
  expect(die?.getAttribute('data-waiting')).toBeNull();
  expect(container.querySelector('.flat-die-sides')?.textContent).toBe('d20');
  expect(container.querySelector('.flat-die-value')?.textContent).toBe('17');
});

test('shows a question mark while the server has not answered, and never settles', () => {
  const onSettled = vi.fn();
  const { container } = render(<FlatDie sides={6} label={null} onSettled={onSettled} />);
  expect(container.querySelector('.flat-die')?.getAttribute('data-waiting')).toBe('true');
  expect(container.querySelector('.flat-die-value')?.textContent).toBe('?');
  act(() => {
    vi.advanceTimersByTime(10_000);
  });
  expect(onSettled).not.toHaveBeenCalled();
});

test('settles after a short fade, once', () => {
  const onSettled = vi.fn();
  render(<FlatDie sides={8} label="5" onSettled={onSettled} />);
  expect(FLAT_SETTLE_MS).toBe(300);
  act(() => {
    vi.advanceTimersByTime(FLAT_SETTLE_MS - 1);
  });
  expect(onSettled).not.toHaveBeenCalled();
  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(onSettled).toHaveBeenCalledTimes(1);
  act(() => {
    vi.advanceTimersByTime(10_000);
  });
  expect(onSettled).toHaveBeenCalledTimes(1);
});

test('settles without a listener', () => {
  render(<FlatDie sides={8} label="5" />);
  act(() => {
    vi.advanceTimersByTime(FLAT_SETTLE_MS);
  });
});

test('does not settle if it leaves first', () => {
  const onSettled = vi.fn();
  const view = render(<FlatDie sides={8} label="5" onSettled={onSettled} />);
  view.unmount();
  act(() => {
    vi.advanceTimersByTime(10_000);
  });
  expect(onSettled).not.toHaveBeenCalled();
});

test('uses the latest listener when the time comes', () => {
  const first = vi.fn();
  const second = vi.fn();
  const view = render(<FlatDie sides={8} label="5" onSettled={first} />);
  view.rerender(<FlatDie sides={8} label="5" onSettled={second} />);
  act(() => {
    vi.advanceTimersByTime(FLAT_SETTLE_MS);
  });
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledTimes(1);
});

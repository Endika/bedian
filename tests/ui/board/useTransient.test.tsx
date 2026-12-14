import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useTransient } from '../../../src/ui/board/useTransient';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Said({ text, seq }: { text: string; seq: number }) {
  return <p data-testid="said">{useTransient(text, seq, 1000)}</p>;
}
const shown = () => document.querySelector('[data-testid="said"]')?.textContent;

describe('what is said for a while', () => {
  test('is shown at once and goes after the time given', () => {
    render(<Said text="Hola" seq={1} />);
    expect(shown()).toBe('Hola');
    act(() => void vi.advanceTimersByTime(999));
    expect(shown()).toBe('Hola');
    act(() => void vi.advanceTimersByTime(1));
    expect(shown()).toBe('');
  });

  test('the same words said again are shown again', () => {
    const { rerender } = render(<Said text="Hola" seq={1} />);
    act(() => void vi.advanceTimersByTime(1000));
    expect(shown()).toBe('');
    rerender(<Said text="Hola" seq={2} />);
    expect(shown()).toBe('Hola');
    act(() => void vi.advanceTimersByTime(1000));
    expect(shown()).toBe('');
  });

  test('new words have all the time again', () => {
    const { rerender } = render(<Said text="Hola" seq={1} />);
    act(() => void vi.advanceTimersByTime(600));
    rerender(<Said text="Adiós" seq={2} />);
    act(() => void vi.advanceTimersByTime(600));
    expect(shown()).toBe('Adiós');
    act(() => void vi.advanceTimersByTime(400));
    expect(shown()).toBe('');
  });

  test('nothing said sets no clock', () => {
    render(<Said text="" seq={1} />);
    expect(vi.getTimerCount()).toBe(0);
    expect(shown()).toBe('');
  });
});

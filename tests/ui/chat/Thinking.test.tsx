import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Thinking } from '../../../src/ui/chat/Thinking';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

test('tells the deed, the step and the seconds, which start again with each step', () => {
  const { container, rerender, unmount } = render(
    <Thinking text="El máster está leyendo la escena…" step="paso 1 de 6" />,
  );
  const small = () => container.querySelector('small')?.textContent;
  expect(container.textContent).toBe('El máster está leyendo la escenapaso 1 de 6 · 0 s');
  pass(4000);
  expect(small()).toBe('paso 1 de 6 · 4 s');
  rerender(<Thinking text="El máster está leyendo la escena…" step="paso 2 de 6" />);
  expect(small()).toBe('paso 2 de 6 · 0 s');
  pass(2000);
  expect(small()).toBe('paso 2 de 6 · 2 s');
  rerender(<Thinking text="Los compañeros están pensando su turno…" step={null} />);
  expect(small()).toBe('0 s');
  pass(1000);
  expect(small()).toBe('1 s');
  unmount();
  pass(1000);
  expect(vi.getTimerCount()).toBe(0);
});

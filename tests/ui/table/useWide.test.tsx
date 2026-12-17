import { act, cleanup, render, screen } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import { useWide } from '../../../src/ui/table/useWide';

function Probe() {
  return <p>{useWide() ? 'wide' : 'narrow'}</p>;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function screenOf(matches: boolean) {
  const listeners = new Set<() => void>();
  const asked: string[] = [];
  const media = {
    matches,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal('matchMedia', (query: string) => {
    asked.push(query);
    return media;
  });
  return { media, listeners, asked };
}

test('asks for 64rem and starts as the screen is', () => {
  const { asked } = screenOf(true);
  render(<Probe />);
  expect(asked[0]).toBe('(min-width: 64rem)');
  expect(screen.getByText('wide')).toBeTruthy();
});

test('is narrow on a narrow screen', () => {
  screenOf(false);
  render(<Probe />);
  expect(screen.getByText('narrow')).toBeTruthy();
});

test('assumes room when the browser cannot be asked', () => {
  vi.stubGlobal('matchMedia', undefined);
  render(<Probe />);
  expect(screen.getByText('wide')).toBeTruthy();
});

test('follows the window and stops listening on leaving', () => {
  const { media, listeners } = screenOf(true);
  const view = render(<Probe />);
  expect(listeners.size).toBe(1);
  media.matches = false;
  act(() => {
    for (const listener of listeners) listener();
  });
  expect(screen.getByText('narrow')).toBeTruthy();
  act(() => view.unmount());
  expect(listeners.size).toBe(0);
});

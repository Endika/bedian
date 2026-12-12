import { act, cleanup, render, screen } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import { usePrefersReducedMotion } from '../../../src/ui/dice/usePrefersReducedMotion';

function Probe() {
  return <p>{usePrefersReducedMotion() ? 'reduced' : 'full'}</p>;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubMedia(matches: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    matches,
    addEventListener: vi.fn((_type: string, listener: () => void) => listeners.add(listener)),
    removeEventListener: vi.fn((_type: string, listener: () => void) => listeners.delete(listener)),
  };
  const matchMedia = vi.fn(() => media);
  vi.stubGlobal('matchMedia', matchMedia);
  return { media, matchMedia, listeners };
}

test('asks for the reduced motion setting of the system', () => {
  const { matchMedia } = stubMedia(true);
  render(<Probe />);
  expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  expect(screen.getByText('reduced')).toBeTruthy();
});

test('is full motion when the system does not ask for less', () => {
  stubMedia(false);
  render(<Probe />);
  expect(screen.getByText('full')).toBeTruthy();
});

test('is full motion when the browser cannot be asked', () => {
  vi.stubGlobal('matchMedia', undefined);
  render(<Probe />);
  expect(screen.getByText('full')).toBeTruthy();
});

test('follows the setting while the page is open and stops listening on leaving', () => {
  const { media, listeners } = stubMedia(false);
  const view = render(<Probe />);
  expect(listeners.size).toBe(1);
  expect(media.addEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  media.matches = true;
  act(() => {
    for (const listener of listeners) listener();
  });
  expect(screen.getByText('reduced')).toBeTruthy();
  act(() => view.unmount());
  expect(media.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  expect(listeners.size).toBe(0);
});

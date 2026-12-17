import { act, cleanup, render, screen } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import { useNearViewport } from '../../../src/ui/maps/useNearViewport';
import { watchObservers } from './fakeObserver';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Probe() {
  const { ref, near } = useNearViewport<HTMLDivElement>();
  return <div ref={ref}>{near ? 'near' : 'far'}</div>;
}

test('is near from the start when the browser cannot observe', () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  render(<Probe />);
  expect(screen.getByText('near')).toBeTruthy();
});

test('is far until the element meets the screen, and stays near afterwards', async () => {
  const observers = watchObservers();
  await act(async () => {
    render(<Probe />);
  });
  expect(screen.getByText('far')).toBeTruthy();
  expect(observers).toHaveLength(1);
  expect(observers[0]?.options).toStrictEqual({ rootMargin: '300px' });
  await act(async () => observers[0]?.report(false));
  expect(screen.getByText('far')).toBeTruthy();
  await act(async () => observers[0]?.report(false, true));
  expect(screen.getByText('near')).toBeTruthy();
  expect(observers[0]?.disconnected).toBe(true);
  expect(observers).toHaveLength(1);
});

test('stops watching when it leaves before arriving', async () => {
  const observers = watchObservers();
  await act(async () => {
    render(<Probe />);
  });
  expect(observers).toHaveLength(1);
  act(() => cleanup());
  expect(observers[0]?.disconnected).toBe(true);
});

import { act, cleanup, renderHook } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { GIVE_UP_MS, useAiThinking } from '../../../src/ui/table/useAiThinking';
import { turnState } from '../../fakes/fakeTurn';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const at = (second: number) => turnState({ phase: 'gm', gmStep: 'ai', updatedAt: second * 1000 });
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

test('the table waits for the AI, and no longer than it could take since its last step', () => {
  const { result, rerender } = renderHook(({ state }) => useAiThinking(state, true), {
    initialProps: { state: at(1) },
  });
  expect(result.current).toStrictEqual({ text: 'El máster está pensando…', step: null });
  pass(GIVE_UP_MS - 1);
  rerender({ state: at(2) });
  pass(GIVE_UP_MS - 1);
  expect(result.current).toStrictEqual({ text: 'El máster está pensando…', step: null });
  pass(1);
  expect(result.current).toBeNull();
  rerender({ state: at(3) });
  expect(result.current).toStrictEqual({ text: 'El máster está pensando…', step: null });
  rerender({ state: turnState() });
  expect(result.current).toBeNull();
});

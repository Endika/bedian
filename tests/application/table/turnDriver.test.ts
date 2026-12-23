import { describe, expect, test } from 'vitest';
import { GRACE_MS, jitterOf, next } from '../../../src/application/table/turnDriver';
import { turnState } from '../../fakes/fakeTurn';

const NOW = 1_000_000;
const JITTER = 2_000;
const gm = turnState({ phase: 'gm', gmStep: 'ai', openedBy: 'opener', updatedAt: NOW });

test('a round is overdue after ten seconds', () => {
  expect(GRACE_MS).toBe(10_000);
});

describe('jitterOf', () => {
  test('is from a second and a half to three seconds', () => {
    expect(jitterOf(0)).toBe(1500);
    expect(jitterOf(0.5)).toBe(2250);
    expect(jitterOf(0.999)).toBe(2998);
  });
});

describe('what is not the AI turn', () => {
  test.each([
    [
      'a copilot proposal under review',
      turnState({ phase: 'gm', gmStep: 'review', openedBy: 'me' }),
    ],
  ])('is idle with %s', (_name, state) => {
    expect(next(state, NOW, 'me', 'run', JITTER)).toBe('idle');
  });
});

describe('who opened the round', () => {
  test('advances at once', () => {
    expect(next(gm, NOW, 'opener', null, JITTER)).toBe('advance-now');
  });

  test('waits for a retry that is not due, without the jitter', () => {
    const state = { ...gm, retryAt: NOW + 10_000 };
    expect(next(state, NOW, 'opener', null, JITTER)).toStrictEqual({ waitMs: 10_000 });
    expect(next(state, NOW + 10_000, 'opener', null, JITTER)).toBe('advance-now');
    expect(next(state, NOW + 9_999, 'opener', null, JITTER)).toStrictEqual({ waitMs: 1 });
  });

  test('a lease wins over a retry time left from before', () => {
    const state = { ...gm, busyUntil: NOW + 5_000, retryAt: NOW - 1 };
    expect(next(state, NOW, 'opener', null, JITTER)).toStrictEqual({ waitMs: 5_000 + GRACE_MS });
  });
});

describe('who was told to run again', () => {
  test('advances at once, whoever they are', () => {
    expect(next(gm, NOW, 'someone', 'run', JITTER)).toBe('advance-now');
  });
});

describe('a watcher', () => {
  test('waits the grace and the jitter after the round last moved', () => {
    expect(next(gm, NOW, 'someone', null, JITTER)).toStrictEqual({ waitMs: GRACE_MS + JITTER });
    expect(next(gm, NOW + GRACE_MS + JITTER, 'someone', null, JITTER)).toBe('advance-now');
    expect(next(gm, NOW + GRACE_MS + JITTER - 1, 'someone', null, JITTER)).toStrictEqual({
      waitMs: 1,
    });
  });

  test('waits the jitter after a retry that is due, with no grace', () => {
    const state = { ...gm, retryAt: NOW + 4_000 };
    expect(next(state, NOW, 'someone', null, JITTER)).toStrictEqual({ waitMs: 4_000 + JITTER });
    expect(next(state, NOW + 4_000 + JITTER, 'someone', null, JITTER)).toBe('advance-now');
  });

  test('waits the grace and the jitter after a lease runs out', () => {
    const state = { ...gm, busyUntil: NOW + 20_000 };
    expect(next(state, NOW, 'someone', null, JITTER)).toStrictEqual({
      waitMs: 20_000 + GRACE_MS + JITTER,
    });
    expect(next(state, NOW + 20_000 + GRACE_MS + JITTER, 'someone', null, JITTER)).toBe(
      'advance-now',
    );
  });
});

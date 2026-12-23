import { describe, expect, test } from 'vitest';
import {
  FLICKER_DIM,
  FLICKER_REACH,
  flicker,
  STEADY,
  seedOf,
} from '../../../src/application/board/flicker';

const times = Array.from({ length: 400 }, (_, n) => n * 0.037);

describe('seedOf', () => {
  test('is between 0 and 1 and the same for the same id', () => {
    for (const id of ['', 'a', 'light-1', 'ñandú']) {
      expect(seedOf(id)).toBeGreaterThanOrEqual(0);
      expect(seedOf(id)).toBeLessThan(1);
      expect(seedOf(id)).toBe(seedOf(id));
    }
  });
});

describe('flicker', () => {
  test('the limits are 5 % of the reach and 15 % of the strength', () => {
    expect([FLICKER_REACH, FLICKER_DIM]).toEqual([0.05, 0.15]);
  });

  test('a steady light never changes', () => {
    expect(STEADY).toEqual({ radius: 1, intensity: 1 });
    for (const t of times) expect(flicker('none', 0.3, t)).toBe(STEADY);
  });

  test('a torch is the two sines of its seed', () => {
    const seed = 0.25;
    const t = 1.3;
    const wobble = (s: number, speed: number) =>
      (Math.sin(t * speed + s * 6.283) * 2 + Math.sin(t * speed * 2.7 + s * 17.1)) / 3;
    expect(flicker('torch', seed, t).radius).toBeCloseTo(1 + 0.05 * wobble(seed, 9), 12);
    expect(flicker('torch', seed, t).intensity).toBeCloseTo(
      1 - 0.15 * (wobble(seed + 0.5, 13) + 1) * 0.5,
      12,
    );
  });

  test('a spell breathes slowly, half as far as a torch', () => {
    const seed = 0.1;
    const t = 0.7;
    const breath = Math.sin(t * 2.4 + seed * 6.283);
    expect(flicker('magic', seed, t)).toEqual({
      radius: 1 + 0.025 * breath,
      intensity: 1 - 0.15 * (breath + 1) * 0.25,
    });
    for (const time of times) {
      const { radius, intensity } = flicker('magic', seed, time);
      expect(Math.abs(radius - 1)).toBeLessThanOrEqual(0.025);
      expect(intensity).toBeGreaterThanOrEqual(0.925);
    }
  });

  const seeds = Array.from({ length: 50 }, (_, n) => seedOf(`light-${n}`));
  const KINDS = ['torch', 'magic'] as const;

  test('is deterministic for every seed, time and kind', () => {
    for (const kind of KINDS) {
      for (const seed of seeds) {
        for (const t of times.slice(0, 40)) {
          expect(flicker(kind, seed, t)).toEqual(flicker(kind, seed, t));
        }
      }
    }
  });
});

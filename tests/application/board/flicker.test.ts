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

  test('is the FNV-1a hash over 2^32', () => {
    expect(seedOf('')).toBeCloseTo(2166136261 / 4294967296, 10);
    expect(seedOf('a')).toBeCloseTo(0xe40c292c / 4294967296, 10);
  });

  test('tells ids apart', () => {
    expect(seedOf('light-1')).not.toBe(seedOf('light-2'));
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

  test('a torch wavers within ±5 % of its reach and loses at most 15 % of its strength', () => {
    const glows = times.map((t) => flicker('torch', 0.3, t));
    for (const { radius, intensity } of glows) {
      expect(radius).toBeGreaterThanOrEqual(0.95);
      expect(radius).toBeLessThanOrEqual(1.05);
      expect(intensity).toBeGreaterThanOrEqual(0.85);
      expect(intensity).toBeLessThanOrEqual(1);
    }
    const radii = glows.map((glow) => glow.radius);
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(0.07);
    const strengths = glows.map((glow) => glow.intensity);
    expect(Math.max(...strengths) - Math.min(...strengths)).toBeGreaterThan(0.1);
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

  test('is the same for the same seed and time, and differs between seeds', () => {
    expect(flicker('torch', 0.4, 2)).toEqual(flicker('torch', 0.4, 2));
    expect(flicker('torch', 0.4, 2)).not.toEqual(flicker('torch', 0.6, 2));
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

  test('stays within its bounds for many seeds over a long time', () => {
    for (const seed of seeds) {
      for (let t = 0; t < 120; t += 0.37) {
        const torch = flicker('torch', seed, t);
        expect(Math.abs(torch.radius - 1)).toBeLessThanOrEqual(0.05);
        expect(torch.intensity).toBeGreaterThanOrEqual(0.85);
        expect(torch.intensity).toBeLessThanOrEqual(1);
        const magic = flicker('magic', seed, t);
        expect(Math.abs(magic.radius - 1)).toBeLessThanOrEqual(0.025);
        expect(magic.intensity).toBeGreaterThanOrEqual(0.925);
        expect(magic.intensity).toBeLessThanOrEqual(1);
      }
    }
  });

  test('moves smoothly: at 30 frames a second no step is bigger than the speed allows', () => {
    const step = 1 / 30;
    const speed = {
      torch: { radius: 0.71, intensity: 1.54 },
      magic: { radius: 0.06, intensity: 0.09 },
    };
    for (const kind of KINDS) {
      for (const seed of seeds) {
        for (let t = 0; t < 30; t += 0.05) {
          const before = flicker(kind, seed, t);
          const after = flicker(kind, seed, t + step);
          expect(Math.abs(after.radius - before.radius)).toBeLessThanOrEqual(
            speed[kind].radius * step,
          );
          expect(Math.abs(after.intensity - before.intensity)).toBeLessThanOrEqual(
            speed[kind].intensity * step,
          );
        }
      }
    }
  });

  test('two seeds do not flicker in step', () => {
    const differ = seeds.filter(
      (seed) =>
        flicker('torch', seed, 1.7).radius !== flicker('torch', seeds[0] as number, 1.7).radius,
    );
    expect(differ.length).toBeGreaterThanOrEqual(seeds.length - 1);
  });
});

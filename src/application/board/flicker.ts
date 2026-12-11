import type { FlickerKind } from '../../domain/board/GridMap';

/** How a light looks at one moment: its radii and its strength, as shares of the steady ones. */
export type Glow = { radius: number; intensity: number };

export const STEADY: Glow = { radius: 1, intensity: 1 };
/** A torch moves its reach by up to this share, and a spell by half as much. */
export const FLICKER_REACH = 0.05;
export const FLICKER_DIM = 0.15;

/** A number from 0 to 1 that tells lights apart, so that two torches never flicker in step. */
export function seedOf(id: string): number {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ (char.codePointAt(0) as number), 16777619);
  return (hash >>> 0) / 4294967296;
}

/** A wobble from -1 to 1: two sines out of step, so the pattern does not repeat to the eye. */
const wobble = (seed: number, t: number, speed: number): number =>
  (Math.sin(t * speed + seed * 6.283) * 2 + Math.sin(t * speed * 2.7 + seed * 17.1)) / 3;

/**
 * The glow of a light at `t` seconds: a torch wavers quickly, a spell breathes slowly, the rest is
 * steady. The same seed and time always give the same glow, and it stays within ±5 % of the radius.
 */
export function flicker(kind: FlickerKind, seed: number, t: number): Glow {
  if (kind === 'torch') {
    return {
      radius: 1 + FLICKER_REACH * wobble(seed, t, 9),
      intensity: 1 - FLICKER_DIM * (wobble(seed + 0.5, t, 13) + 1) * 0.5,
    };
  }
  if (kind === 'magic') {
    const breath = Math.sin(t * 2.4 + seed * 6.283);
    return {
      radius: 1 + (FLICKER_REACH / 2) * breath,
      intensity: 1 - FLICKER_DIM * (breath + 1) * 0.25,
    };
  }
  return STEADY;
}

import { describe, expect, it } from 'vitest';
import type { LightLevel } from '../../../src/domain/board/visibility/lightLevels';
import type { VisionPolicy } from '../../../src/domain/mechanics/VisionPolicy';
import { deepFreeze } from './contractHelpers';

const LEVELS: readonly LightLevel[] = ['dark', 'dim', 'bright'];
const DARKVISION = [0, 30, 60, 120] as const;
const DISTANCES = [0, 5, 30, 60, 61, 120, 500] as const;
const OFFSETS = [-7, -3, -1, 0, 1, 2, 5] as const;
const brightness = (level: LightLevel): number => LEVELS.indexOf(level);

/** What any vision policy must satisfy, whatever rules it implements. */
export function describeVisionPolicy(name: string, policy: VisionPolicy): void {
  describe(`${name} fulfils the vision contract`, () => {
    it('never throws and is deterministic', () => {
      for (const level of LEVELS) {
        for (const darkvisionFeet of DARKVISION) {
          for (const distance of DISTANCES) {
            const senses = { darkvisionFeet };
            expect(policy.perceivedLight(level, distance, senses)).toBe(
              policy.perceivedLight(level, distance, senses),
            );
          }
        }
      }
    });

    it('gives one of the three light levels, never darker than the light there is', () => {
      for (const level of LEVELS) {
        for (const darkvisionFeet of DARKVISION) {
          for (const distance of DISTANCES) {
            const seen = policy.perceivedLight(level, distance, { darkvisionFeet });
            expect(LEVELS).toContain(seen);
            expect(brightness(seen)).toBeGreaterThanOrEqual(brightness(level));
          }
        }
      }
    });

    it('sees no worse with a longer darkvision or from nearer', () => {
      for (const level of LEVELS) {
        for (const distance of DISTANCES) {
          let before = -1;
          for (const darkvisionFeet of DARKVISION) {
            const now = brightness(policy.perceivedLight(level, distance, { darkvisionFeet }));
            expect(now).toBeGreaterThanOrEqual(before);
            before = now;
          }
        }
        for (const darkvisionFeet of DARKVISION) {
          let before = Number.POSITIVE_INFINITY;
          for (const distance of DISTANCES) {
            const now = brightness(policy.perceivedLight(level, distance, { darkvisionFeet }));
            expect(now).toBeLessThanOrEqual(before);
            before = now;
          }
        }
      }
    });

    it('sees by plain bright light with or without darkvision', () => {
      for (const darkvisionFeet of DARKVISION) {
        for (const distance of DISTANCES) {
          expect(policy.perceivedLight('bright', distance, { darkvisionFeet })).toBe('bright');
        }
      }
    });

    it('measures distance as a finite amount, zero for the same cell, whatever the signs of the offsets', () => {
      for (const cellFeet of [5, 10]) {
        expect(policy.distanceFeet(0, 0, cellFeet)).toBe(0);
        for (const dx of OFFSETS) {
          for (const dy of OFFSETS) {
            const feet = policy.distanceFeet(dx, dy, cellFeet);
            expect(Number.isFinite(feet)).toBe(true);
            expect(feet).toBe(policy.distanceFeet(dx, dy, cellFeet));
            expect(policy.distanceFeet(-dx, dy, cellFeet)).toBe(feet);
            expect(policy.distanceFeet(dx, -dy, cellFeet)).toBe(feet);
            expect(policy.distanceFeet(dy, dx, cellFeet)).toBe(feet);
          }
        }
      }
    });

    it('measures a cell no nearer than the larger of its offsets, and no nearer the farther out it is', () => {
      for (const cellFeet of [5, 10]) {
        for (const dx of OFFSETS) {
          for (const dy of OFFSETS) {
            const feet = policy.distanceFeet(dx, dy, cellFeet);
            expect(feet).toBeGreaterThanOrEqual(Math.max(Math.abs(dx), Math.abs(dy)) * cellFeet);
            if (dx >= 0 && dy >= 0) {
              expect(policy.distanceFeet(dx + 1, dy, cellFeet)).toBeGreaterThanOrEqual(feet);
              expect(policy.distanceFeet(dx, dy + 1, cellFeet)).toBeGreaterThanOrEqual(feet);
            }
          }
        }
      }
    });

    it('works on frozen inputs', () => {
      const senses = deepFreeze({ darkvisionFeet: 60 });
      expect(() => policy.perceivedLight('dim', 5, senses)).not.toThrow();
    });
  });
}

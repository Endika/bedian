import { describe, expect, it } from 'vitest';
import { SIZE_CATEGORIES, type Terrain } from '../../../src/domain/board/GridMap';
import type { MovementPolicy } from '../../../src/domain/mechanics/MovementPolicy';
import { deepFreeze } from './contractHelpers';

const TERRAINS: readonly Terrain[] = ['normal', 'difficult', 'water', 'impassable'];
const CELL_FEET = [5, 10] as const;

/** Every combination of up to three cells of terrain. */
const footprints: readonly (readonly Terrain[])[] = [
  [],
  ...TERRAINS.map((a) => [a]),
  ...TERRAINS.flatMap((a) => TERRAINS.map((b) => [a, b])),
  ...TERRAINS.flatMap((a) => TERRAINS.flatMap((b) => TERRAINS.map((c) => [a, b, c]))),
];

/** What any movement policy must satisfy, whatever rules it implements. */
export function describeMovementPolicy(name: string, policy: MovementPolicy): void {
  describe(`${name} fulfils the movement contract`, () => {
    it('never throws and is deterministic', () => {
      for (const cellFeet of CELL_FEET) {
        for (const terrains of footprints) {
          expect(policy.stepFeet(terrains, cellFeet)).toBe(policy.stepFeet(terrains, cellFeet));
        }
        for (const mover of SIZE_CATEGORIES) {
          for (const occupant of SIZE_CATEGORIES) {
            for (const hostile of [true, false]) {
              expect(policy.crossing(mover, occupant, hostile)).toBe(
                policy.crossing(mover, occupant, hostile),
              );
            }
          }
        }
      }
    });

    it('prices a step with a positive whole or null amount, never below the cheapest step', () => {
      for (const cellFeet of CELL_FEET) {
        const cheapest = policy.cheapestStepFeet(cellFeet);
        expect(cheapest).toBeGreaterThan(0);
        for (const terrains of footprints) {
          const feet = policy.stepFeet(terrains, cellFeet);
          if (feet !== null) {
            expect(Number.isFinite(feet)).toBe(true);
            expect(feet).toBeGreaterThanOrEqual(cheapest);
          }
        }
      }
    });

    it('cannot cross a footprint with impassable terrain in it', () => {
      for (const cellFeet of CELL_FEET) {
        for (const terrains of footprints.filter((cells) => cells.includes('impassable'))) {
          expect(policy.stepFeet(terrains, cellFeet)).toBeNull();
        }
      }
    });

    it('charges no less for a footprint when a cell of it is replaced by a harder one', () => {
      for (const cellFeet of CELL_FEET) {
        const normal = policy.stepFeet(['normal'], cellFeet) as number;
        for (const terrain of ['difficult', 'water'] as const) {
          expect(policy.stepFeet([terrain], cellFeet) as number).toBeGreaterThanOrEqual(normal);
          expect(policy.stepFeet(['normal', terrain], cellFeet) as number).toBeGreaterThanOrEqual(
            normal,
          );
        }
      }
    });

    it('lets a token walk through a friendly one, whatever their sizes', () => {
      for (const mover of SIZE_CATEGORIES) {
        for (const occupant of SIZE_CATEGORIES) {
          expect(policy.crossing(mover, occupant, false)).toBe('free');
        }
      }
    });

    it('gives one of the three crossings, and never blocks a Tiny creature', () => {
      for (const mover of SIZE_CATEGORIES) {
        for (const occupant of SIZE_CATEGORIES) {
          expect(['blocked', 'free', 'difficult']).toContain(
            policy.crossing(mover, occupant, true),
          );
        }
        expect(policy.crossing(mover, 'tiny', true)).not.toBe('blocked');
      }
    });

    it('prices difficult crossings with terrain that it can cross', () => {
      for (const cellFeet of CELL_FEET) {
        expect(policy.stepFeet(['difficult'], cellFeet)).not.toBeNull();
      }
    });

    it('works on frozen inputs', () => {
      const terrains = deepFreeze<Terrain[]>(['normal', 'difficult']);
      expect(() => policy.stepFeet(terrains, 5)).not.toThrow();
    });
  });
}

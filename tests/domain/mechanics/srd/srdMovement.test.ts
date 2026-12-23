import { describe, expect, it } from 'vitest';
import type { SizeCategory, Terrain } from '../../../../src/domain/board/GridMap';
import type { Crossing } from '../../../../src/domain/mechanics/MovementPolicy';
import { srdMovement } from '../../../../src/domain/mechanics/srd/srdMovement';

describe('srdMovement', () => {
  it.each<[string, Terrain[], number, number | null]>([['a plain square', ['normal'], 5, 5]])(
    'prices %s',
    (_name, terrains, cellFeet, expected) => {
      expect(srdMovement.stepFeet(terrains, cellFeet)).toBe(expected);
    },
  );

  it('never charges less than a square', () => {
    expect(srdMovement.cheapestStepFeet(5)).toBe(5);
    expect(srdMovement.cheapestStepFeet(10)).toBe(10);
  });

  it.each<[string, SizeCategory, SizeCategory, boolean, Crossing]>([
    ['a Tiny foe as a Gargantuan token', 'gargantuan', 'tiny', true, 'free'],
  ])('lets a token cross %s: %s', (_name, mover, occupant, hostile, expected) => {
    expect(srdMovement.crossing(mover, occupant, hostile)).toBe(expected);
  });
});

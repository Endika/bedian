import { describe, expect, it } from 'vitest';
import type { SizeCategory, Terrain } from '../../../../src/domain/board/GridMap';
import type { Crossing } from '../../../../src/domain/mechanics/MovementPolicy';
import { srdMovement } from '../../../../src/domain/mechanics/srd/srdMovement';

describe('srdMovement', () => {
  it.each<[string, Terrain[], number, number | null]>([
    ['a plain square', ['normal'], 5, 5],
    ['difficult terrain, which costs double', ['difficult'], 5, 10],
    ['water, which is swum and costs double', ['water'], 5, 10],
    ['impassable terrain', ['impassable'], 5, null],
    ['a footprint priced by its worst cell', ['normal', 'difficult', 'normal', 'water'], 5, 10],
    ['a footprint with one impassable cell', ['normal', 'impassable', 'difficult'], 5, null],
    ['difficult terrain on a map of 10 foot cells', ['difficult'], 10, 20],
    ['no cell at all', [], 5, 5],
  ])('prices %s', (_name, terrains, cellFeet, expected) => {
    expect(srdMovement.stepFeet(terrains, cellFeet)).toBe(expected);
  });

  it('never charges less than a square', () => {
    expect(srdMovement.cheapestStepFeet(5)).toBe(5);
    expect(srdMovement.cheapestStepFeet(10)).toBe(10);
  });

  it.each<[string, SizeCategory, SizeCategory, boolean, Crossing]>([
    ['a friend of any size', 'tiny', 'gargantuan', false, 'free'],
    ['a friend of the same size', 'large', 'large', false, 'free'],
    ['a foe of the same size', 'large', 'large', true, 'blocked'],
    ['a foe one category larger', 'medium', 'large', true, 'blocked'],
    ['a foe one category smaller', 'huge', 'large', true, 'blocked'],
    ['a Small foe as a Medium token', 'medium', 'small', true, 'blocked'],
    ['a Tiny foe as a Small token', 'small', 'tiny', true, 'free'],
    ['a Tiny foe as a Gargantuan token', 'gargantuan', 'tiny', true, 'free'],
    ['a Tiny foe as a Tiny token', 'tiny', 'tiny', true, 'free'],
    ['a foe two categories larger', 'medium', 'huge', true, 'difficult'],
    ['a foe three categories larger', 'small', 'gargantuan', true, 'difficult'],
    ['a foe two categories smaller', 'large', 'small', true, 'difficult'],
    ['a foe five categories smaller', 'gargantuan', 'tiny', true, 'free'],
    ['a foe four categories smaller', 'gargantuan', 'small', true, 'difficult'],
    ['a Medium foe as a Tiny token', 'tiny', 'medium', true, 'difficult'],
  ])('lets a token cross %s: %s', (_name, mover, occupant, hostile, expected) => {
    expect(srdMovement.crossing(mover, occupant, hostile)).toBe(expected);
  });
});

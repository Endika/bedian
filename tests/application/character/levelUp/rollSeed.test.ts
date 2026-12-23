import { describe, expect, test } from 'vitest';
import { hitPointSeed } from '../../../../src/application/character/levelUp/rollSeed';

describe('hitPointSeed', () => {
  test('is the same for the same character and level, whenever it is asked', () => {
    expect(hitPointSeed('abc', 2)).toBe(hitPointSeed('abc', 2));
    expect(hitPointSeed('abc', 2)).toBe(318890691);
  });

  test('changes with the level reached and with the character', () => {
    expect(hitPointSeed('abc', 3)).toBe(302113072);
    expect(hitPointSeed('abd', 2)).toBe(2967772390);
  });
});

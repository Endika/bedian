import { describe, expect, test } from 'vitest';
import { speaksOf, tongueOf } from '../../../src/application/ai/creatureTongue';
import { full, token } from './contextFixtures';

describe('tongueOf', () => {
  test.each([['giant-spider', { languageIds: [], speaks: false }]])(
    '%s: %j',
    (monsterId, tongue) => {
      expect(tongueOf(token({ monsterId }), full.monsters)).toStrictEqual(tongue);
    },
  );

  test('speaksOf tells whether the creature can speak, or null when it is unknown', () => {
    expect(speaksOf(token({ monsterId: 'skeleton' }), full.monsters)).toBe(false);
    expect(speaksOf(token({ monsterId: 'goblin-warrior' }), full.monsters)).toBe(true);
    expect(speaksOf(token({ monsterId: null }), full.monsters)).toBeNull();
  });
});

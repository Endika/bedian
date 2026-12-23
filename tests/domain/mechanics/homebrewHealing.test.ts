import { expect, test } from 'vitest';
import type { HomebrewEffect } from '../../../src/domain/character/Homebrew';
import { heals, rollHealing } from '../../../src/domain/mechanics/homebrewHealing';
import type { Rng } from '../../../src/domain/shared/Rng';

const highest: Rng = { nextInt: (_, most) => most };
const healing = (dice: string): HomebrewEffect => ({ kind: 'healing', dice });

test.each<[string, readonly HomebrewEffect[], boolean, number]>([
  ['a plain number', [healing('5')], true, 5],
])('an item heals %s', (_, effects, does, points) => {
  expect(heals({ effects })).toBe(does);
  expect(rollHealing({ effects }, highest)).toBe(points);
});

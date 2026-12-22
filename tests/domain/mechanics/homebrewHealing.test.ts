import { expect, test } from 'vitest';
import type { HomebrewEffect } from '../../../src/domain/character/Homebrew';
import { heals, rollHealing } from '../../../src/domain/mechanics/homebrewHealing';
import type { Rng } from '../../../src/domain/shared/Rng';

const highest: Rng = { nextInt: (_, most) => most };
const healing = (dice: string): HomebrewEffect => ({ kind: 'healing', dice });
const words: HomebrewEffect = { kind: 'words', text: 'Brilla.' };

test.each<[string, readonly HomebrewEffect[], boolean, number]>([
  ['dice and a constant', [healing('2d4+2')], true, 10],
  ['a plain number', [healing('5')], true, 5],
  ['every amount together', [healing('1d8'), words, healing('3')], true, 11],
  ['never less than nothing', [healing('1d4-9')], true, 0],
  ['nothing with what is no roll', [healing('mucho')], false, 0],
  ['nothing with what does something else', [words], false, 0],
])('an item heals %s', (_, effects, does, points) => {
  expect(heals({ effects })).toBe(does);
  expect(rollHealing({ effects }, highest)).toBe(points);
});

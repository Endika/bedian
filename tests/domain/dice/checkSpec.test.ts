import { expect, test } from 'vitest';
import { isBareCheck, withCheckBonus } from '../../../src/domain/dice/checkSpec';

test.each([
  ['1d20', 3, '1d20+3'],
  ['1d20+0', 3, '1d20+3'],
  ['1d20-12', -1, '1d20-1'],
  ['1d20+5', 0, '1d20'],
  ['2d20kh1+5>=15', 3, '2d20kh1+3>=15'],
  ['1d20+9+1d4>=15', 3, '1d20+1d4+3>=15'],
  ['1D20+12D4', 3, '1D20+12D4+3'],
  ['1d20+1d%', 3, '1d20+1d%+3'],
  ['1d20<=-5', 2, '1d20+2<=-5'],
])('%s with %i is %s', (notation, bonus, spec) => {
  expect(withCheckBonus(notation, bonus)).toBe(spec);
});

test.each(['d20', '1d20', '1D20+5', '1d20-1', '2d20kh1', '2d20kl1+12>=15', '1d20=20'])(
  '%s is the d20 of a check',
  (notation) => {
    expect(isBareCheck(notation)).toBe(true);
  },
);

test.each(['1d6', '3d20', '1d20+1d4', '1d20+5+2', '1d200', 'x1d20', '2d20kh2'])(
  '%s is not',
  (notation) => {
    expect(isBareCheck(notation)).toBe(false);
  },
);

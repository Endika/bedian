import { expect, test } from 'vitest';
import { clamp } from '../../../src/domain/shared/clamp';

test('a number stays between its limits', () => {
  expect([-1, 0, 2, 5, 9].map((value) => clamp(value, 0, 5))).toStrictEqual([0, 0, 2, 5, 5]);
});

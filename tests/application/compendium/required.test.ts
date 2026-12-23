import { expect, test } from 'vitest';
import { required } from '../../../src/application/compendium/required';

test('a gap in the data is an error', () => {
  expect(() => required([1], 1)).toThrow(RangeError);
  expect(() => required([], 0)).toThrow(RangeError);
});

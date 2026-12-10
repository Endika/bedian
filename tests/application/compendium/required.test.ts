import { expect, test } from 'vitest';
import { required } from '../../../src/application/compendium/required';

test('gives the item at the index, even a falsy one', () => {
  expect(required([0, 5], 0)).toBe(0);
  expect(required(['a', 'b'], 1)).toBe('b');
});

test('a gap in the data is an error', () => {
  expect(() => required([1], 1)).toThrow(RangeError);
  expect(() => required([], 0)).toThrow(RangeError);
});

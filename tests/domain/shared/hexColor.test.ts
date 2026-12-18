import { describe, expect, test } from 'vitest';
import { isHexColor } from '../../../src/domain/shared/hexColor';

describe('isHexColor', () => {
  test.each(['#000000', '#ffffff', '#c93c3c', '#0a9f1b'])('accepts %s', (color) => {
    expect(isHexColor(color)).toBe(true);
  });

  test.each([
    ['uppercase', '#C93C3C'],
    ['with no hash', 'c93c3c'],
    ['short', '#c33'],
    ['too long', '#c93c3c0'],
    ['with an extra at the end', '#c93c3cff'],
    ['text before it', 'x#c93c3c'],
    ['with a letter that is no digit', '#c93c3g'],
    ['a name', 'red'],
    ['a number', 0xc93c3c],
    ['null', null],
    ['a list that reads as a colour', ['#c93c3c']],
  ])('refuses %s', (_name, value) => {
    expect(isHexColor(value)).toBe(false);
  });
});

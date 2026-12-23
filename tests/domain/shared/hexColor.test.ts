import { describe, expect, test } from 'vitest';
import { isHexColor } from '../../../src/domain/shared/hexColor';

describe('isHexColor', () => {
  test.each(['#000000'])('accepts %s', (color) => {
    expect(isHexColor(color)).toBe(true);
  });

  test.each([['a list that reads as a colour', ['#c93c3c']]])('refuses %s', (_name, value) => {
    expect(isHexColor(value)).toBe(false);
  });
});

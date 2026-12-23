import { describe, expect, test } from 'vitest';
import {
  DEFAULT_BAR_COLORS,
  inkOn,
  isBarColors,
  withBarColor,
} from '../../../src/domain/campaign/barColors';

describe('isBarColors', () => {
  test('accepts three colours, the default ones included', () => {
    expect(isBarColors(DEFAULT_BAR_COLORS)).toBe(true);
    expect(isBarColors(['#000000', '#ffffff', '#123456'])).toBe(true);
  });
});

describe('inkOn', () => {
  test.each([['#008900', '#ffffff']])('on %s is %s', (color, ink) => {
    expect(inkOn(color)).toBe(ink);
  });

  test('turns where the contrast with black and with white is the same', () => {
    expect(inkOn('#757575')).toBe('#ffffff');
    expect(inkOn('#777777')).toBe('#000000');
  });

  test('counts each channel by its weight: pure green is light, pure red and blue are dark', () => {
    expect(inkOn('#00ff00')).toBe('#000000');
    expect(inkOn('#ff0000')).toBe('#000000');
    expect(inkOn('#0000ff')).toBe('#ffffff');
    expect(inkOn('#0a0a0a')).toBe('#ffffff');
  });
});

describe('withBarColor', () => {
  const colors = ['#111111', '#222222', '#333333'] as const;

  test.each([
    [0, ['#abcdef', '#222222', '#333333']],
    [1, ['#111111', '#abcdef', '#333333']],
    [2, ['#111111', '#222222', '#abcdef']],
  ])('changes only the colour of the place %i', (place, expected) => {
    expect(withBarColor(colors, place, '#abcdef')).toEqual(expected);
  });
});

import { describe, expect, test } from 'vitest';
import {
  DEFAULT_BAR_COLORS,
  inkOn,
  isBarColor,
  isBarColors,
  withBarColor,
} from '../../../src/domain/campaign/barColors';

describe('isBarColor', () => {
  test.each(['#000000', '#ffffff', '#c93c3c', '#0a9f1b'])('accepts %s', (color) => {
    expect(isBarColor(color)).toBe(true);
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
    expect(isBarColor(value)).toBe(false);
  });
});

describe('isBarColors', () => {
  test('accepts three colours, the default ones included', () => {
    expect(isBarColors(DEFAULT_BAR_COLORS)).toBe(true);
    expect(isBarColors(['#000000', '#ffffff', '#123456'])).toBe(true);
  });

  test.each([
    ['not a list', '#000000'],
    ['two colours', ['#000000', '#ffffff']],
    ['four colours', ['#000000', '#ffffff', '#123456', '#654321']],
    ['a colour that is no colour', ['#000000', 'red', '#123456']],
  ])('refuses %s', (_name, value) => {
    expect(isBarColors(value)).toBe(false);
  });
});

describe('inkOn', () => {
  test.each([
    ['#000000', '#ffffff'],
    ['#ffffff', '#000000'],
    ['#c93c3c', '#ffffff'],
    ['#3f9d57', '#000000'],
    ['#3b78d4', '#000000'],
    ['#ffff00', '#000000'],
    ['#00008b', '#ffffff'],
    ['#008900', '#ffffff'],
  ])('on %s is %s', (color, ink) => {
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

  test('changes none for a place there is not', () => {
    expect(withBarColor(colors, 3, '#abcdef')).toEqual(colors);
  });
});

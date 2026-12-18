import { describe, expect, test } from 'vitest';
import {
  isTokenBar,
  isTokenBars,
  MAX_BAR_NAME,
  MAX_BAR_VALUE,
  NO_BARS,
  shownBars,
  type TokenBar,
} from '../../../src/domain/board/tokenBars';

const bar = (overrides: Partial<TokenBar> = {}): TokenBar => ({
  name: 'Fuerza',
  current: 4,
  max: 10,
  extra: 5,
  shown: false,
  ...overrides,
});

describe('isTokenBar', () => {
  test('accepts a bar with its five keys', () => {
    expect(isTokenBar(bar())).toBe(true);
  });

  test('accepts the limits the database accepts', () => {
    expect(isTokenBar(bar({ name: 'a'.repeat(MAX_BAR_NAME), current: 0, max: 1, extra: 0 }))).toBe(
      true,
    );
    expect(
      isTokenBar(bar({ current: MAX_BAR_VALUE, max: MAX_BAR_VALUE, extra: MAX_BAR_VALUE })),
    ).toBe(true);
    expect(isTokenBar(bar({ name: 'F' }))).toBe(true);
    expect(isTokenBar(bar({ name: 'é'.repeat(MAX_BAR_NAME) }))).toBe(true);
    expect(isTokenBar(bar({ name: '😀'.repeat(MAX_BAR_NAME) }))).toBe(true);
  });

  test.each([
    ['null', null],
    ['text', 'bar'],
    ['a number', 3],
    ['a list', [bar()]],
  ])('refuses %s', (_name, value) => {
    expect(isTokenBar(value)).toBe(false);
  });

  test('refuses a key more or a key less', () => {
    expect(isTokenBar({ ...bar(), color: 'red' })).toBe(false);
    const { shown: _shown, ...without } = bar();
    expect(isTokenBar(without)).toBe(false);
    expect(isTokenBar({ ...without, other: true })).toBe(false);
  });

  test.each([
    ['an empty name', { name: '' }],
    ['a name with a space before', { name: ' A' }],
    ['a name with a space after', { name: 'A ' }],
    ['a name that is too long', { name: 'a'.repeat(MAX_BAR_NAME + 1) }],
    ['a name that is a number', { name: 5 as unknown as string }],
    ['a maximum of 0', { max: 0, current: 0 }],
    ['a maximum that is too big', { max: MAX_BAR_VALUE + 1, current: 0 }],
    ['a maximum with decimals', { max: 10.5 }],
    ['a maximum that is text', { max: '10' as unknown as number }],
    ['a negative current', { current: -1 }],
    ['a current above the maximum', { current: 11 }],
    ['a current with decimals', { current: 1.5 }],
    ['a negative extra', { extra: -1 }],
    ['an extra that is too big', { extra: MAX_BAR_VALUE + 1 }],
    ['an extra with decimals', { extra: 0.5 }],
    ['a shown that is not a boolean', { shown: 1 as unknown as boolean }],
  ])('refuses %s', (_name, overrides) => {
    expect(isTokenBar(bar(overrides))).toBe(false);
  });

  test('keeps a name with a space inside, and a maximum that is not a whole number out', () => {
    expect(isTokenBar(bar({ name: 'Fuerza bruta' }))).toBe(true);
    expect(isTokenBar(bar({ max: Number.NaN, current: 0 }))).toBe(false);
  });
});

describe('isTokenBars', () => {
  test('accepts three places, whatever they hold', () => {
    expect(isTokenBars(NO_BARS)).toBe(true);
    expect(isTokenBars([bar(), null, bar({ name: 'Magia' })])).toBe(true);
  });

  test.each([
    ['not a list', {}],
    ['null', null],
    ['two places', [null, null]],
    ['four places', [null, null, null, null]],
    ['a place that is not a bar', [null, null, { name: 'x' }]],
    ['a place that is undefined', [null, undefined, null]],
  ])('refuses %s', (_name, value) => {
    expect(isTokenBars(value)).toBe(false);
  });
});

describe('shownBars', () => {
  const bars = [bar({ name: 'Fuerza', shown: true }), bar({ name: 'Magia' }), null] as const;

  test('the one who carries the token reads all its bars', () => {
    expect(shownBars(bars, true)).toEqual(bars);
  });

  test('anyone else reads only the bars shown to the table, each in its place', () => {
    expect(shownBars(bars, false)).toEqual([bars[0], null, null]);
  });

  test('a token with none has none for anyone', () => {
    expect(shownBars(NO_BARS, true)).toEqual(NO_BARS);
    expect(shownBars(NO_BARS, false)).toEqual(NO_BARS);
  });

  test('does not change the bars it is given', () => {
    shownBars(bars, false);
    expect(bars[1]).toEqual(bar({ name: 'Magia' }));
  });
});

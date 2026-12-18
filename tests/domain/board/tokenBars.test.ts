import { describe, expect, test } from 'vitest';
import {
  barShares,
  barText,
  isTokenBar,
  isTokenBars,
  MAX_BAR_NAME,
  MAX_BAR_VALUE,
  NO_BARS,
  recoverOnBar,
  sameBars,
  shownBars,
  spendOnBar,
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

describe('sameBars', () => {
  test('is true for the same bars, whatever order their keys came in', () => {
    const reordered = { shown: false, extra: 5, max: 10, current: 4, name: 'Fuerza' };
    expect(sameBars([bar(), null, null], [reordered, null, null])).toBe(true);
    expect(sameBars(NO_BARS, NO_BARS)).toBe(true);
  });

  test.each([
    ['a name', { name: 'Furia' }],
    ['a current', { current: 5 }],
    ['a maximum', { max: 11 }],
    ['an extra', { extra: 6 }],
    ['a shown', { shown: true }],
  ])('is false when %s differs', (_name, overrides) => {
    expect(sameBars([bar(), null, null], [bar(overrides), null, null])).toBe(false);
  });

  test('is false when a place has a bar in one and none in the other, in either order', () => {
    expect(sameBars([bar(), null, null], NO_BARS)).toBe(false);
    expect(sameBars(NO_BARS, [bar(), null, null])).toBe(false);
  });

  test('is false for a different number of places', () => {
    expect(sameBars([null, null], NO_BARS)).toBe(false);
  });
});

describe('barText', () => {
  test('says what it holds over the maximum, and the extra on top when there is one', () => {
    expect(barText(bar())).toBe('9/10 (+5)');
    expect(barText(bar({ current: 10, extra: 5 }))).toBe('15/10 (+5)');
    expect(barText(bar({ extra: 0 }))).toBe('4/10');
  });
});

describe('spendOnBar', () => {
  test('takes the extra first and then what is left', () => {
    expect(spendOnBar(bar({ current: 10, extra: 5 }), 3)).toEqual(bar({ current: 10, extra: 2 }));
    expect(spendOnBar(bar({ current: 10, extra: 5 }), 5)).toEqual(bar({ current: 10, extra: 0 }));
    expect(spendOnBar(bar({ current: 10, extra: 5 }), 8)).toEqual(bar({ current: 7, extra: 0 }));
  });

  test('takes only what is left when there is no extra', () => {
    expect(spendOnBar(bar({ current: 4, extra: 0 }), 3)).toEqual(bar({ current: 1, extra: 0 }));
  });

  test('stops at 0', () => {
    expect(spendOnBar(bar({ current: 4, extra: 2 }), 100)).toEqual(bar({ current: 0, extra: 0 }));
    expect(spendOnBar(bar({ current: 4, extra: 2 }), 6)).toEqual(bar({ current: 0, extra: 0 }));
  });

  test('does not change the bar it is given, nor its name and whether it is shown', () => {
    const before = bar({ shown: true });
    expect(spendOnBar(before, 2)).toMatchObject({ name: 'Fuerza', max: 10, shown: true });
    expect(before).toEqual(bar({ shown: true }));
  });
});

describe('recoverOnBar', () => {
  test('adds to what is left, up to the maximum, and leaves the extra as it is', () => {
    expect(recoverOnBar(bar({ current: 4, extra: 5 }), 3)).toEqual(bar({ current: 7, extra: 5 }));
    expect(recoverOnBar(bar({ current: 4, extra: 5 }), 6)).toEqual(bar({ current: 10, extra: 5 }));
    expect(recoverOnBar(bar({ current: 4, extra: 5 }), 100)).toEqual(
      bar({ current: 10, extra: 5 }),
    );
  });
});

describe('barShares', () => {
  test('are what is left and the extra over the maximum while the bar is not over it', () => {
    expect(barShares(bar({ current: 4, extra: 0 }))).toEqual({ left: 0.4, extra: 0 });
    expect(barShares(bar({ current: 5, extra: 5 }))).toEqual({ left: 0.5, extra: 0.5 });
  });

  test('are over the whole of what it holds when it is over the maximum', () => {
    expect(barShares(bar({ current: 10, max: 10, extra: 10 }))).toEqual({ left: 0.5, extra: 0.5 });
  });

  test('are none for a bar with nothing in it', () => {
    expect(barShares(bar({ current: 0, extra: 0 }))).toEqual({ left: 0, extra: 0 });
  });
});

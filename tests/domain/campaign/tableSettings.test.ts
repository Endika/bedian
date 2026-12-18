import { describe, expect, test } from 'vitest';
import {
  DEFAULT_TABLE_SETTINGS,
  GM_MODES,
  MAX_LIMIT_LENGTH,
  MAX_LIMITS,
  normalizeLimits,
  PLAY_MODES,
  type TableSettings,
  validateTableSettings,
} from '../../../src/domain/campaign/tableSettings';

const withLimits = (lines: string[], veils: string[] = []): TableSettings => ({
  ...DEFAULT_TABLE_SETTINGS,
  lines,
  veils,
});
const many = (n: number) => Array.from({ length: n }, (_, i) => `item ${i}`);

test('the constants', () => {
  expect(MAX_LIMITS).toBe(10);
  expect(MAX_LIMIT_LENGTH).toBe(120);
  expect(PLAY_MODES).toStrictEqual(['facil', 'normal', 'heroe']);
  expect(GM_MODES).toStrictEqual(['ia', 'copiloto', 'humano']);
});

test('the defaults are a normal game run by the AI, in metres, with brief replies, no limits and no romance', () => {
  expect(DEFAULT_TABLE_SETTINGS).toStrictEqual({
    playMode: 'normal',
    gmMode: 'ia',
    lines: [],
    veils: [],
    romance: false,
    distanceUnit: 'm',
    replyLength: 'breve',
    barColors: ['#c93c3c', '#3f9d57', '#3b78d4'],
  });
});

describe('normalizeLimits', () => {
  test('trims, drops empty items and keeps the first of the repeats, in order', () => {
    expect(normalizeLimits(['  b ', 'a', '', '   ', 'b', 'a', 'c'])).toStrictEqual(['b', 'a', 'c']);
  });

  test('repeats are found after trimming and are case sensitive', () => {
    expect(normalizeLimits(['a', ' a ', 'A'])).toStrictEqual(['a', 'A']);
  });

  test('trims every space at the end, not just the last one', () => {
    expect(normalizeLimits(['a   '])).toStrictEqual(['a']);
  });

  test('trims only spaces, as the database does, and keeps tabs and line breaks', () => {
    expect(normalizeLimits(['\ta ', ' b\n', '\t'])).toStrictEqual(['\ta', 'b\n', '\t']);
  });

  test('keeps inner spaces and an empty list stays empty', () => {
    expect(normalizeLimits([' a  b '])).toStrictEqual(['a  b']);
    expect(normalizeLimits([])).toStrictEqual([]);
  });

  test('does not change its input', () => {
    const input = [' a ', 'a'];
    normalizeLimits(input);
    expect(input).toStrictEqual([' a ', 'a']);
  });
});

describe('validateTableSettings', () => {
  test('defaults and an empty list are valid', () => {
    expect(validateTableSettings(DEFAULT_TABLE_SETTINGS)).toStrictEqual([]);
  });

  test('10 items are fine and 11 are too many, in lines and in veils', () => {
    expect(validateTableSettings(withLimits(many(10), many(10)))).toStrictEqual([]);
    expect(validateTableSettings(withLimits(many(11)))).toStrictEqual([
      { field: 'lines', reason: 'too_many' },
    ]);
    expect(validateTableSettings(withLimits([], many(11)))).toStrictEqual([
      { field: 'veils', reason: 'too_many' },
    ]);
  });

  test('the items that are dropped do not count', () => {
    const padded = [...many(10), '', '  ', 'item 0', ' item 1 '];
    expect(validateTableSettings(withLimits(padded))).toStrictEqual([]);
  });

  test('120 characters are fine and 121 are too long, counted after trimming', () => {
    expect(validateTableSettings(withLimits(['a'.repeat(120)]))).toStrictEqual([]);
    expect(validateTableSettings(withLimits([` ${'a'.repeat(120)} `]))).toStrictEqual([]);
    const long = 'a'.repeat(121);
    expect(validateTableSettings(withLimits([long], [long]))).toStrictEqual([
      { field: 'lines', reason: 'too_long', item: long },
      { field: 'veils', reason: 'too_long', item: long },
    ]);
  });

  test('characters count as the database counts them, not as UTF-16 units', () => {
    expect(validateTableSettings(withLimits(['😀'.repeat(120)]))).toStrictEqual([]);
    expect(validateTableSettings(withLimits(['😀'.repeat(121)]))).toHaveLength(1);
  });

  test('every problem is reported', () => {
    const long = 'b'.repeat(121);
    expect(validateTableSettings(withLimits([...many(10), long]))).toStrictEqual([
      { field: 'lines', reason: 'too_many' },
      { field: 'lines', reason: 'too_long', item: long },
    ]);
  });
});

import { describe, expect, test } from 'vitest';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import {
  cleanSettings,
  issueMessage,
  pickTableSettings,
  sameSettings,
} from '../../../src/ui/campaign/settingsDraft';

const base = { ...DEFAULT_TABLE_SETTINGS, lines: ['a', 'b'], veils: ['c'] };

describe('pickTableSettings', () => {
  test('keeps only the table fields', () => {
    const wide = { ...base, role: 'gm', allowPhysicalDice: true };
    expect(pickTableSettings(wide)).toEqual(base);
  });
});

describe('cleanSettings', () => {
  test('cleans both lists and leaves the rest', () => {
    const dirty = {
      ...base,
      playMode: 'heroe' as const,
      lines: [' a ', '', 'a', 'b'],
      veils: [' '],
    };
    expect(cleanSettings(dirty)).toEqual({ ...base, playMode: 'heroe', veils: [] });
  });
});

describe('sameSettings', () => {
  test('is true for equal and for merely untidy settings', () => {
    expect(sameSettings(base, { ...base })).toBe(true);
    expect(sameSettings(base, { ...base, lines: [' a', 'b ', 'a', ''] })).toBe(true);
  });

  test.each([
    ['playMode', { playMode: 'facil' }],
    ['gmMode', { gmMode: 'humano' }],
    ['romance', { romance: true }],
    ['distanceUnit', { distanceUnit: 'ft' }],
    ['replyLength', { replyLength: 'detallado' }],
    ['lines', { lines: ['a'] }],
    ['lines content', { lines: ['a', 'x'] }],
    ['veils', { veils: ['c', 'd'] }],
    ['veils content', { veils: ['d'] }],
  ] as const)('is false when %s differs', (_name, change) => {
    expect(sameSettings(base, { ...base, ...change })).toBe(false);
  });
});

describe('issueMessage', () => {
  test('tells the cap and the length', () => {
    expect(issueMessage({ field: 'lines', reason: 'too_many' })).toBe(
      'Caben como mucho 10 temas en esta lista: quita alguno antes de añadir otro.',
    );
    expect(issueMessage({ field: 'lines', reason: 'too_long', item: 'x' })).toBe(
      'Ese tema es demasiado largo: caben hasta 120 caracteres.',
    );
  });
});

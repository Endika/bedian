import { describe, expect, test } from 'vitest';
import { cleanTokenLabel } from '../../../src/domain/board/tokenLabel';

describe('cleanTokenLabel', () => {
  test('keeps a label as it is and takes only the spaces around it', () => {
    expect(cleanTokenLabel('Orco')).toBe('Orco');
    expect(cleanTokenLabel('  Orco  ')).toBe('Orco');
    expect(cleanTokenLabel(' Orco')).toBe(' Orco');
    expect(cleanTokenLabel(' \tOrco')).toBeNull();
  });

  test('accepts one character and forty, counted as characters and not units', () => {
    expect(cleanTokenLabel('x')).toBe('x');
    expect(cleanTokenLabel('ñ'.repeat(40))).toBe('ñ'.repeat(40));
    expect(cleanTokenLabel('😀'.repeat(40))).toBe('😀'.repeat(40));
  });

  test('refuses nothing, forty-one characters, and spaces that count only after trimming', () => {
    expect(cleanTokenLabel('')).toBeNull();
    expect(cleanTokenLabel('   ')).toBeNull();
    expect(cleanTokenLabel('x'.repeat(41))).toBeNull();
    expect(cleanTokenLabel(`  ${'x'.repeat(41)}  `)).toBeNull();
    expect(cleanTokenLabel(`  ${'x'.repeat(40)}  `)).toBe('x'.repeat(40));
  });

  test('refuses control characters and lone surrogates', () => {
    expect(cleanTokenLabel('Or\nco')).toBeNull();
    expect(cleanTokenLabel('Or\u0000co')).toBeNull();
    expect(cleanTokenLabel('Or\ud800co')).toBeNull();
  });
});

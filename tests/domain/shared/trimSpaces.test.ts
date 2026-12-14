import { describe, expect, test } from 'vitest';
import { trimSpaces } from '../../../src/domain/shared/trimSpaces';

describe('trimSpaces', () => {
  test('takes every space around the text and none inside', () => {
    expect(trimSpaces('  Sala  del trono  ')).toBe('Sala  del trono');
    expect(trimSpaces(' a')).toBe('a');
    expect(trimSpaces('a ')).toBe('a');
    expect(trimSpaces('   ')).toBe('');
  });

  test('keeps any other whitespace, as btrim does', () => {
    expect(trimSpaces('\ta\n')).toBe('\ta\n');
    expect(trimSpaces('\u00a0a\u3000')).toBe('\u00a0a\u3000');
  });
});

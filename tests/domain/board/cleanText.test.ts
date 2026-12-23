import { expect, test } from 'vitest';
import { isCleanText, removeUncleanText } from '../../../src/domain/board/cleanText';

test('removeUncleanText takes out what isCleanText refuses and nothing else', () => {
  const dirty =
    'a\u0000b\n\u2028c\u2029d\u200ee\u200ff\u202ag\u202eh\u2066i\u2069j\ud800k\udc00l 😀 ñ';
  expect(removeUncleanText(dirty)).toBe('abcdefghijkl 😀 ñ');
  expect(isCleanText(removeUncleanText(dirty))).toBe(true);
});

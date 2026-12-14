import { expect, test } from 'vitest';
import { isCleanText, removeUncleanText } from '../../../src/domain/board/cleanText';

test('plain text, accents, emoji and spaces are clean', () => {
  for (const text of ['', 'Cripta', 'Ñandú ñ', 'Sala 1 - norte', '😀', '日本語', ' ']) {
    expect(isCleanText(text), JSON.stringify(text)).toBe(true);
  }
});

test('control characters are not', () => {
  for (const code of [0, 1, 9, 10, 13, 31, 127, 128, 159]) {
    expect(isCleanText(`a${String.fromCharCode(code)}b`), `U+${code}`).toBe(false);
  }
});

test('the characters just outside the control ranges are clean', () => {
  expect(isCleanText(String.fromCharCode(32))).toBe(true);
  expect(isCleanText(String.fromCharCode(126))).toBe(true);
  expect(isCleanText(String.fromCharCode(160))).toBe(true);
});

test('a lone surrogate is not, at the start, the middle or the end', () => {
  for (const text of ['\ud800', 'a\ud800b', '\udc00', 'a\udc00b', 'ab\udbff', '\udfffab']) {
    expect(isCleanText(text), JSON.stringify(text)).toBe(false);
  }
});

test('a surrogate pair is clean, even next to lone ones being absent', () => {
  expect(isCleanText('😀')).toBe(true);
  expect(isCleanText('😀😀')).toBe(true);
  expect(isCleanText('😀\ud83d')).toBe(false);
  expect(isCleanText('\ude00😀')).toBe(false);
});

test('line and paragraph separators are not clean', () => {
  expect(isCleanText('a\u2028b')).toBe(false);
  expect(isCleanText('a\u2029b')).toBe(false);
  expect(isCleanText('a\u2027b')).toBe(true);
  expect(isCleanText('a\u202fb')).toBe(true);
});

test('the bidirectional controls are not clean, and the characters around them are', () => {
  const forbidden = [
    0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069,
  ];
  for (const code of forbidden) {
    expect(isCleanText(`a${String.fromCharCode(code)}b`), `U+${code.toString(16)}`).toBe(false);
  }
  for (const code of [0x200b, 0x200c, 0x200d, 0x2010, 0x2065, 0x206a, 0x2070]) {
    expect(isCleanText(`a${String.fromCharCode(code)}b`), `U+${code.toString(16)}`).toBe(true);
  }
});

test('removeUncleanText takes out what isCleanText refuses and nothing else', () => {
  const dirty =
    'a\u0000b\n\u2028c\u2029d\u200ee\u200ff\u202ag\u202eh\u2066i\u2069j\ud800k\udc00l 😀 ñ';
  expect(removeUncleanText(dirty)).toBe('abcdefghijkl 😀 ñ');
  expect(isCleanText(removeUncleanText(dirty))).toBe(true);
});

import { describe, expect, test } from 'vitest';
import { betterMarks, foundNew } from '../../../src/server/board/betterMarks';

const notice = (zoneId: string, score: number, dc = 10) => ({
  zoneId,
  score,
  dc,
  found: score >= dc,
  at: { x: 0, y: 0 },
});

const mark = (zoneId: string, tokenId: string, score: number, dc = 10) => ({
  zoneId,
  tokenId,
  score,
  dc,
  found: score >= dc,
});

describe('betterMarks', () => {
  test('keeps what no mark of the token has, and what beats the one it has, and nothing else', () => {
    const stored = [
      mark('a', 't', 10),
      mark('b', 't', 10),
      mark('c', 't', 10),
      mark('d', 'other', 20),
    ];
    expect(
      betterMarks(
        [notice('a', 11), notice('b', 10), notice('c', 9), notice('d', 5), notice('e', 1)],
        stored,
        't',
      ),
    ).toStrictEqual([
      { zoneId: 'a', score: 11, dc: 10 },
      { zoneId: 'd', score: 5, dc: 10 },
      { zoneId: 'e', score: 1, dc: 10 },
    ]);
  });

  test('keeps a score below zero when there is nothing to beat', () => {
    expect(betterMarks([notice('a', -5)], [], 't')).toStrictEqual([
      { zoneId: 'a', score: -5, dc: 10 },
    ]);
  });
});

describe('foundNew', () => {
  const stored = [mark('a', 't', 12), mark('b', 't', 3), mark('c', 'other', 12)];

  test('is true when a zone is met the difficulty of that the token had not met it of before', () => {
    expect(foundNew([notice('b', 10)], stored, 't')).toBe(true);
    expect(foundNew([notice('c', 10)], stored, 't')).toBe(true);
    expect(foundNew([notice('e', 10)], stored, 't')).toBe(true);
    expect(foundNew([notice('a', 15), notice('d', 9), notice('b', 10)], stored, 't')).toBe(true);
  });

  test('is false for what it found already, what it did not find, and nothing', () => {
    expect(foundNew([notice('a', 15)], stored, 't')).toBe(false);
    expect(foundNew([notice('d', 9), notice('a', 15)], stored, 't')).toBe(false);
    expect(foundNew([], stored, 't')).toBe(false);
  });
});

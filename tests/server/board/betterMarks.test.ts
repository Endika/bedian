import { describe, expect, test } from 'vitest';
import type { Zone } from '../../../src/domain/board/GridMap';
import { betterMarks, foundNew } from '../../../src/server/board/betterMarks';

const hider = (id: string, cells: number[]): Zone => ({
  id,
  kind: 'secret',
  name: 'Lobo',
  dc: 10,
  skillId: null,
  cells,
});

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
        [],
      ),
    ).toStrictEqual([
      { zoneId: 'a', score: 11, dc: 10 },
      { zoneId: 'd', score: 5, dc: 10 },
      { zoneId: 'e', score: 1, dc: 10 },
    ]);
  });

  test('keeps a score below zero when there is nothing to beat', () => {
    expect(betterMarks([notice('a', -5)], [], 't', [])).toStrictEqual([
      { zoneId: 'a', score: -5, dc: 10 },
    ]);
  });

  test('keeps where a creature that hides was noticed, and nothing of where it is when it was not', () => {
    expect(
      betterMarks([notice('lobo', 10), notice('oso', 9), notice('losa', 12)], [], 't', [
        hider('lobo', [3, 4]),
        hider('oso', [7]),
      ]),
    ).toStrictEqual([
      { zoneId: 'lobo', score: 10, dc: 10, cells: [3, 4] },
      { zoneId: 'oso', score: 9, dc: 10 },
      { zoneId: 'losa', score: 12, dc: 10 },
    ]);
  });

  test('moves the mark of a creature noticed elsewhere, with the best score it had, and only if it is noticed', () => {
    const stored = [{ ...mark('lobo', 't', 15), cells: [3] }];
    const there = (score: number, cells: number[]) =>
      betterMarks([notice('lobo', score)], stored, 't', [hider('lobo', cells)]);
    expect(there(11, [4])).toStrictEqual([{ zoneId: 'lobo', score: 15, dc: 10, cells: [4] }]);
    expect(there(16, [3])).toStrictEqual([{ zoneId: 'lobo', score: 16, dc: 10, cells: [3] }]);
    expect(there(15, [3])).toStrictEqual([]);
    expect(there(9, [4])).toStrictEqual([]);
  });
});

describe('foundNew', () => {
  const stored = [mark('a', 't', 12), mark('b', 't', 3), mark('c', 'other', 12)];

  test('is true when a zone is met the difficulty of that the token had not met it of before', () => {
    expect(foundNew([notice('b', 10)], stored, 't', [])).toBe(true);
    expect(foundNew([notice('c', 10)], stored, 't', [])).toBe(true);
    expect(foundNew([notice('e', 10)], stored, 't', [])).toBe(true);
    expect(foundNew([notice('a', 15), notice('d', 9), notice('b', 10)], stored, 't', [])).toBe(
      true,
    );
  });

  test('is false for what it found already, what it did not find, and nothing', () => {
    expect(foundNew([notice('a', 15)], stored, 't', [])).toBe(false);
    expect(foundNew([notice('d', 9), notice('a', 15)], stored, 't', [])).toBe(false);
    expect(foundNew([], stored, 't', [])).toBe(false);
  });

  test('is true for a creature noticed in another place than before, and false in the same one', () => {
    const known = [{ ...mark('lobo', 't', 15), cells: [3] }];
    const again = (score: number, cells: number[]) =>
      foundNew([notice('lobo', score)], known, 't', [hider('lobo', cells)]);
    expect(again(11, [4])).toBe(true);
    expect(again(11, [3])).toBe(false);
    expect(again(9, [4])).toBe(false);
  });
});

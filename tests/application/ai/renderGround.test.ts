import { describe, expect, test } from 'vitest';
import {
  describeGround,
  GROUND_RADIUS,
  MAX_GROUND_TOKENS,
  renderGround,
} from '../../../src/application/ai/renderGround';
import { estimateTokens, newestThatFit } from '../../../src/application/ai/tokenEstimate';
import { groundRows } from '../../../src/domain/board/groundRows';
import { openMap, withTerrain } from '../../domain/board/moveFixtures';

const all = () => true;
const rocky = (width: number, height: number, rock: readonly [number, number][]) =>
  rock.reduce((map, [x, y]) => withTerrain(map, { x, y }, 'impassable'), openMap(width, height));

describe('the text of the ground', () => {
  test('is a header and a line by row, with ranges and single columns', () => {
    const text = renderGround([
      {
        y: 2,
        ranges: [
          [0, 3],
          [5, 5],
          [7, 9],
        ],
      },
      { y: 3, ranges: [[1, 1]] },
    ]);
    expect(text.split('\n').slice(1)).toStrictEqual(['2: 0-3,5,7-9', '3: 1']);
    expect(text.split('\n')[0]).toContain('never put a token there');
  });

  test('is nothing for no rows', () => {
    expect(renderGround([])).toBe('');
  });
});

describe('describing the ground', () => {
  test('is nothing when all that is looked at is ground', () => {
    expect(describeGround(openMap(8, 8), [{ x: 3, y: 3, size: 1 }], all)).toBe('');
  });

  test('tells the rock near the anchors', () => {
    const map = rocky(6, 3, [[3, 1]]);
    expect(
      describeGround(map, [{ x: 0, y: 1, size: 1 }], all)
        .split('\n')
        .slice(1),
    ).toStrictEqual(['0: 0-5', '1: 0-2,4-5', '2: 0-5']);
  });

  test('does not tell a rock that is out of the radius', () => {
    const far = GROUND_RADIUS + 2;
    const map = rocky(far + 2, 1, [[far + 1, 0]]);
    expect(describeGround(map, [{ x: 0, y: 0, size: 1 }], all)).toBe('');
  });

  test('keeps to the cap by looking less far, and then by dropping rows', () => {
    const width = 60;
    const map = rocky(width, width, [[30, 30]]);
    const rows = describeGround(map, [{ x: 30, y: 30, size: 1 }], all);
    expect(estimateTokens(rows)).toBeLessThanOrEqual(MAX_GROUND_TOKENS);
    expect(rows).toContain('30: 24-29,31-36');

    const wide = Array.from({ length: 40 }, (_, index) => ({ x: index, y: index, size: 1 }));
    const noisy = rocky(
      60,
      60,
      Array.from({ length: 1500 }, (_, index): [number, number] => [
        (index * 7) % 60,
        (index * 13) % 60,
      ]),
    );
    const text = describeGround(noisy, wide, all);
    expect(estimateTokens(text)).toBeLessThanOrEqual(MAX_GROUND_TOKENS);
    expect(text.split('\n').length).toBeGreaterThan(1);
  });

  test('is nothing when not even one row fits', () => {
    const wide = rocky(
      1000,
      1,
      Array.from({ length: 500 }, (_, index): [number, number] => [index * 2 + 1, 0]),
    );
    const anchors = Array.from({ length: 1000 }, (_, index) => ({ x: index, y: 0, size: 1 }));
    expect(describeGround(wide, anchors, all)).toBe('');
  });

  const pillared = (width: number, rows: number) => {
    let map = openMap(width, rows);
    for (let y = 0; y < rows; y++) {
      for (let x = 1; x < width; x += 2) map = withTerrain(map, { x, y }, 'impassable');
    }
    return map;
  };

  test('keeps the whole radius when it takes exactly the cap', () => {
    const map = pillared(547, 1);
    const anchors = Array.from({ length: 43 }, (_, index) => ({
      x: index * 13 + 6,
      y: 0,
      size: 1,
    }));
    const whole = renderGround(groundRows(map, anchors, GROUND_RADIUS, all).rows);
    expect(estimateTokens(whole)).toBe(MAX_GROUND_TOKENS);
    expect(describeGround(map, anchors, all)).toBe(whole);
  });

  test('looks less far, and not only drops rows, when the radius is too much', () => {
    const map = pillared(60, 60);
    const anchors = Array.from({ length: 20 }, (_, index) => ({ x: 30, y: index * 3, size: 1 }));
    const text = describeGround(map, anchors, all);
    expect(estimateTokens(text)).toBeLessThanOrEqual(MAX_GROUND_TOKENS);
    const lines = text.split('\n');
    expect(lines[1]).toBe('0: 28,30,32');
    expect(lines).toHaveLength(61);
  });

  test('looks at least one cell around, and then drops the rows from the top', () => {
    const map = pillared(100, 12);
    const anchors = [1, 4, 7, 10].flatMap((y) =>
      Array.from({ length: 100 }, (_, x) => ({ x, y, size: 1 })),
    );
    const rows = describeGround(map, anchors, all)
      .split('\n')
      .slice(1)
      .map((line) => Number.parseInt(line, 10));
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.at(-1)).toBe(11);
    expect(rows).toStrictEqual(
      Array.from({ length: rows.length }, (_, i) => 11 - rows.length + 1 + i),
    );
  });

  test('does not look less far than one cell around, even when two do not fit either', () => {
    const map = pillared(100, 12);
    const anchors = [1, 4, 7, 10].flatMap((y) =>
      Array.from({ length: 20 }, (_, index) => ({ x: index * 5, y, size: 1 })),
    );
    const tokensAt = (radius: number) =>
      estimateTokens(renderGround(groundRows(map, anchors, radius, all).rows));
    expect(tokensAt(2)).toBeGreaterThan(MAX_GROUND_TOKENS);
    expect(tokensAt(1)).toBeGreaterThan(MAX_GROUND_TOKENS);
    expect(describeGround(map, anchors, all)).toBe(
      renderGround(
        newestThatFit(groundRows(map, anchors, 1, all).rows, renderGround, MAX_GROUND_TOKENS),
      ),
    );
  });
});

import { describe, expect, test } from 'vitest';
import { edgeSegment } from '../../../../src/application/board/table/edgeSegment';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';

describe('where an edge lies', () => {
  test('a horizontal edge runs along the top of its cell', () => {
    expect(edgeSegment(6, { axis: 'horizontal', index: horizontalIndex(6, 2, 3) })).toStrictEqual({
      x1: 2,
      y1: 3,
      x2: 3,
      y2: 3,
    });
  });

  test('a vertical edge runs down the left of its cell', () => {
    expect(edgeSegment(6, { axis: 'vertical', index: verticalIndex(6, 4, 1) })).toStrictEqual({
      x1: 4,
      y1: 1,
      x2: 4,
      y2: 2,
    });
  });

  test('the right border is the last vertical edge of its row', () => {
    expect(edgeSegment(6, { axis: 'vertical', index: verticalIndex(6, 6, 2) })).toStrictEqual({
      x1: 6,
      y1: 2,
      x2: 6,
      y2: 3,
    });
  });
});

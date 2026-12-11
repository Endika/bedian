import { describe, expect, test } from 'vitest';
import {
  edgeSegment,
  hoverEdge,
  runPreview,
} from '../../../../src/application/board/editor/edgePreview';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';

const H = (x: number, y: number) =>
  ({ axis: 'horizontal', index: horizontalIndex(6, x, y) }) as const;
const V = (x: number, y: number) => ({ axis: 'vertical', index: verticalIndex(6, x, y) }) as const;
const layout = { width: 6, height: 4, cellPx: 40 };

describe('edgeSegment', () => {
  test('a horizontal edge runs one cell right from its grid point', () => {
    expect(edgeSegment(H(2, 3), 6)).toEqual({ x1: 2, y1: 3, x2: 3, y2: 3 });
    expect(edgeSegment(H(5, 4), 6)).toEqual({ x1: 5, y1: 4, x2: 6, y2: 4 });
  });

  test('a vertical edge runs one cell down; there are width + 1 of them a row', () => {
    expect(edgeSegment(V(6, 1), 6)).toEqual({ x1: 6, y1: 1, x2: 6, y2: 2 });
    expect(edgeSegment(V(0, 3), 6)).toEqual({ x1: 0, y1: 3, x2: 0, y2: 4 });
  });
});

describe('hoverEdge', () => {
  test('a wall tool near a line targets that edge, within 30 % of a cell', () => {
    expect(hoverEdge('wall', { x: 100, y: 82 }, layout)).toEqual(H(2, 2));
    expect(hoverEdge('eraser', { x: 92, y: 60 }, layout)).toEqual(V(2, 1));
    expect(hoverEdge('door', { x: 100, y: 92 }, layout)).toEqual(H(2, 2));
    expect(hoverEdge('door', { x: 100, y: 93 }, layout)).toBeNull();
  });

  test('other tools and the middle of a cell target nothing', () => {
    expect(hoverEdge('select', { x: 100, y: 80 }, layout)).toBeNull();
    expect(hoverEdge('terrain', { x: 100, y: 80 }, layout)).toBeNull();
    expect(hoverEdge('window', { x: 100, y: 100 }, layout)).toBeNull();
  });
});

describe('runPreview', () => {
  test('nothing drawn has no segments and no nodes', () => {
    expect(runPreview([], 6)).toEqual({ segments: [], nodes: [] });
  });

  test('a straight run has its edges and a node at each end', () => {
    expect(runPreview([H(1, 2), H(2, 2), H(3, 2)], 6)).toEqual({
      segments: [
        { x1: 1, y1: 2, x2: 2, y2: 2 },
        { x1: 2, y1: 2, x2: 3, y2: 2 },
        { x1: 3, y1: 2, x2: 4, y2: 2 },
      ],
      nodes: [
        { x: 1, y: 2 },
        { x: 4, y: 2 },
      ],
    });
  });

  test('an edge taken twice counts once', () => {
    expect(runPreview([V(1, 0), V(1, 1), V(1, 0)], 6).nodes).toEqual([
      { x: 1, y: 0 },
      { x: 1, y: 2 },
    ]);
    expect(runPreview([V(1, 0), V(1, 1), V(1, 0)], 6).segments).toHaveLength(2);
  });

  test('a broken run has the ends of each piece', () => {
    expect(runPreview([H(0, 0), H(3, 0)], 6).nodes).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 3, y: 0 },
      { x: 4, y: 0 },
    ]);
  });
});

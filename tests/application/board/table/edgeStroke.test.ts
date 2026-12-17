import { describe, expect, test } from 'vitest';
import { extendStroke, startStroke } from '../../../../src/application/board/table/edgeStroke';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';

const layout = { width: 8, height: 8, cellPx: 40 };
const at = (cellsX: number, cellsY: number) => ({ x: cellsX * 40, y: cellsY * 40 });
const across = (x: number, y: number) => ({ axis: 'horizontal', index: horizontalIndex(8, x, y) });
const down = (x: number, y: number) => ({ axis: 'vertical', index: verticalIndex(8, x, y) });

describe('startStroke', () => {
  test('takes the edge under the pointer', () => {
    expect(startStroke(at(2.5, 3), layout)).toStrictEqual({
      origin: at(2.5, 3),
      last: at(2.5, 3),
      axis: null,
      run: [across(2, 3)],
    });
  });

  test('takes nothing in the middle of a cell', () => {
    expect(startStroke(at(2.5, 3.5), layout).run).toStrictEqual([]);
  });
});

describe('extendStroke', () => {
  test('a short move does not settle the direction, only follows the pointer', () => {
    const start = startStroke(at(2.5, 3), layout);
    const moved = extendStroke(start, at(2.8, 3), layout);
    expect(moved.axis).toBeNull();
    expect(moved.last).toStrictEqual(at(2.8, 3));
    expect(moved.run).toStrictEqual(start.run);
  });

  test('half a cell away is enough, and a move that is too diagonal settles nothing', () => {
    const start = startStroke(at(2.5, 3), layout);
    expect(extendStroke(start, at(3, 3), layout).axis).toBe('horizontal');
    expect(extendStroke(start, at(3, 3.4), layout).axis).toBeNull();
  });

  test('a drag along a line takes a straight run, dropping what the press took on another axis', () => {
    const start = startStroke(at(2, 3.2), layout);
    expect(start.run).toStrictEqual([down(2, 3)]);
    const moved = extendStroke(start, at(4.5, 3), layout);
    expect(moved.axis).toBe('horizontal');
    expect(moved.run).toStrictEqual([across(2, 3), across(3, 3), across(4, 3)]);
  });

  test('a drag down a line takes vertical edges', () => {
    const start = startStroke(at(2, 3.5), layout);
    const moved = extendStroke(start, at(2, 5.5), layout);
    expect(moved.axis).toBe('vertical');
    expect(moved.run).toStrictEqual([down(2, 3), down(2, 4), down(2, 5)]);
  });

  test('once settled, each move adds the edges from where the last one ended', () => {
    const first = extendStroke(startStroke(at(1, 3.5), layout), at(1, 4.5), layout);
    const next = extendStroke(first, at(1, 6.5), layout);
    expect(next.run).toStrictEqual([down(1, 3), down(1, 4), down(1, 5), down(1, 6)]);
    expect(next.last).toStrictEqual(at(1, 6.5));
    expect(next.axis).toBe('vertical');
  });

  test('does not change the stroke it was given', () => {
    const start = startStroke(at(2.5, 3), layout);
    const copy = structuredClone(start);
    extendStroke(start, at(5, 3), layout);
    expect(start).toStrictEqual(copy);
  });

  test('a drag back over what it took does not take it twice', () => {
    const out = extendStroke(startStroke(at(1, 3.5), layout), at(1, 5.5), layout);
    const back = extendStroke(out, at(1, 3.5), layout);
    expect(back.run).toStrictEqual([down(1, 3), down(1, 4), down(1, 5)]);
  });

  test('a move too short to pick an axis keeps the edge the press took, whatever lies along the move', () => {
    const start = startStroke(at(2, 3.2), layout);
    const moved = extendStroke(start, at(2.3, 3.2), layout);
    expect(moved.axis).toBeNull();
    expect(moved.run).toStrictEqual([down(2, 3)]);
  });

  test('once the axis is set, a diagonal drag stays on it', () => {
    const locked = extendStroke(startStroke(at(1, 3.5), layout), at(1, 4.5), layout);
    const moved = extendStroke(locked, at(4, 6.5), layout);
    expect(moved.axis).toBe('vertical');
    expect(moved.run.every(({ axis }) => axis === 'vertical')).toBe(true);
    expect(moved.run).toStrictEqual([
      down(1, 3),
      { axis: 'vertical', index: 37 },
      { axis: 'vertical', index: 47 },
      { axis: 'vertical', index: 48 },
      { axis: 'vertical', index: 58 },
    ]);
  });
});

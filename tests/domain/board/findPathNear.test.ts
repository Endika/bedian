import { describe, expect, it } from 'vitest';
import { cellsBeside, findPathNear } from '../../../src/domain/board/findPathNear';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { context, mover, openMap, pawn } from './moveFixtures';

const boxOf = ({ x, y, size }: ReturnType<typeof pawn>) => ({ x, y, width: size, height: size });

const flat = (cells: readonly { x: number; y: number }[]): string =>
  cells.map(({ x, y }) => `${x},${y}`).join(' ');

describe('cellsBeside', () => {
  it('lists the eight cells around a single cell for a token of one cell, row by row', () => {
    expect(flat(cellsBeside(mover(0, 0), boxOf(pawn('a', 3, 3))))).toBe(
      '2,2 3,2 4,2 2,3 4,3 2,4 3,4 4,4',
    );
  });

  it('goes around an object that is wider than it is high', () => {
    const cells = cellsBeside(mover(0, 0), { x: 3, y: 3, width: 2, height: 1 });
    expect(flat(cells)).toBe('2,2 3,2 4,2 5,2 2,3 5,3 2,4 3,4 4,4 5,4');
  });

  it('keeps a large token clear of a target it would otherwise cover', () => {
    const cells = cellsBeside(mover(0, 0, 2), boxOf(pawn('a', 4, 4)));
    expect(cells).toHaveLength(12);
    expect(cells).toContainEqual({ x: 2, y: 2 });
    expect(cells).toContainEqual({ x: 3, y: 2 });
    expect(cells).toContainEqual({ x: 5, y: 5 });
    expect(cells).toContainEqual({ x: 5, y: 3 });
    for (const covering of [
      { x: 3, y: 3 },
      { x: 3, y: 4 },
      { x: 4, y: 3 },
      { x: 4, y: 4 },
    ]) {
      expect(cells).not.toContainEqual(covering);
    }
  });
});

describe('findPathNear', () => {
  const near = (map: ReturnType<typeof openMap>, token = mover(0, 0), target = pawn('a', 5, 0)) =>
    findPathNear(map, token, boxOf(target), srdMovement, context());

  it('ends on the cheapest cell beside the target', () => {
    const target = pawn('a', 5, 0);
    const route = near(openMap(8, 4, [mover(0, 0), target]), mover(0, 0), target);
    expect(route?.at).toEqual({ x: 4, y: 0 });
    expect(route?.cost).toBe(20);
    expect(route?.path.at(-1)).toEqual({ x: 4, y: 0 });
  });

  it('breaks ties on cost and row by the lowest column', () => {
    const target = pawn('a', 2, 2);
    const route = near(openMap(5, 5, [mover(2, 4), target]), mover(2, 4), target);
    expect(route?.at).toEqual({ x: 1, y: 3 });
  });
});

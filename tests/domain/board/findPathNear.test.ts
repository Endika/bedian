import { describe, expect, it } from 'vitest';
import { cellsBeside, findPathNear } from '../../../src/domain/board/findPathNear';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { context, mover, openMap, pawn, withWall } from './moveFixtures';

const flat = (cells: readonly { x: number; y: number }[]): string =>
  cells.map(({ x, y }) => `${x},${y}`).join(' ');

describe('cellsBeside', () => {
  it('lists the eight cells around a single cell for a token of one cell, row by row', () => {
    expect(flat(cellsBeside(mover(0, 0), pawn('a', 3, 3)))).toBe('2,2 3,2 4,2 2,3 4,3 2,4 3,4 4,4');
  });

  it('keeps a large token clear of a target it would otherwise cover', () => {
    const cells = cellsBeside(mover(0, 0, 2), pawn('a', 4, 4));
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

  it('leaves out every cell that would cover a large target', () => {
    const cells = cellsBeside(mover(0, 0), pawn('a', 3, 3, 2));
    expect(cells).toHaveLength(12);
    expect(cells).not.toContainEqual({ x: 3, y: 3 });
    expect(cells).not.toContainEqual({ x: 4, y: 4 });
    expect(cells).toContainEqual({ x: 5, y: 4 });
    expect(cells).toContainEqual({ x: 2, y: 2 });
  });
});

describe('findPathNear', () => {
  const near = (map: ReturnType<typeof openMap>, token = mover(0, 0), target = pawn('a', 5, 0)) =>
    findPathNear(map, token, target, srdMovement, context());

  it('ends on the cheapest cell beside the target', () => {
    const target = pawn('a', 5, 0);
    const route = near(openMap(8, 4, [mover(0, 0), target]), mover(0, 0), target);
    expect(route?.at).toEqual({ x: 4, y: 0 });
    expect(route?.cost).toBe(20);
    expect(route?.path.at(-1)).toEqual({ x: 4, y: 0 });
  });

  it('stays put, at no cost, when the token is already beside the target', () => {
    const target = pawn('a', 1, 1);
    const route = near(openMap(5, 5, [mover(0, 0), target]), mover(0, 0), target);
    expect(route).toEqual({ path: [], cost: 0, at: { x: 0, y: 0 } });
  });

  it('breaks ties on cost by the lowest row', () => {
    const target = pawn('a', 2, 2);
    const route = near(openMap(5, 5, [mover(0, 2), target]), mover(0, 2), target);
    expect(route?.at).toEqual({ x: 1, y: 1 });
  });

  it('breaks ties on cost and row by the lowest column', () => {
    const target = pawn('a', 2, 2);
    const route = near(openMap(5, 5, [mover(2, 4), target]), mover(2, 4), target);
    expect(route?.at).toEqual({ x: 1, y: 3 });
  });

  it('prefers a cell that costs less over one that comes first', () => {
    const target = pawn('a', 3, 3);
    const route = near(openMap(6, 6, [mover(5, 5), target]), mover(5, 5), target);
    expect(route?.at).toEqual({ x: 4, y: 4 });
    expect(route?.cost).toBe(5);
  });

  it('skips cells that are taken or cannot be reached and uses the next', () => {
    const target = pawn('a', 3, 0);
    const blocker = pawn('b', 2, 0);
    const map = openMap(6, 3, [mover(0, 0), target, blocker]);
    const route = findPathNear(map, mover(0, 0), target, srdMovement, context());
    expect(route?.at).toEqual({ x: 2, y: 1 });
  });

  it('is null when no cell beside the target can be reached', () => {
    let map = openMap(6, 3, [mover(0, 0), pawn('a', 4, 1)]);
    for (let y = 0; y < 3; y++) map = withWall(map, { x: 1, y }, { x: 2, y });
    expect(findPathNear(map, mover(0, 0), pawn('a', 4, 1), srdMovement, context())).toBeNull();
  });

  it('gives a large token a cell where its whole footprint fits beside the target', () => {
    const target = pawn('a', 5, 1);
    const big = mover(0, 0, 2);
    const route = findPathNear(openMap(8, 4, [big, target]), big, target, srdMovement, context());
    expect(route?.at).toEqual({ x: 3, y: 0 });
  });
});

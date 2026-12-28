import { describe, expect, it } from 'vitest';
import { cellsBeside, findPathNear } from '../../../src/domain/board/findPathNear';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { context, mover, openMap, pawn, withEdge, withWall } from './moveFixtures';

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

  describe('with a wall beside the target', () => {
    const target = pawn('a', 3, 1);
    const from = mover(0, 1);
    const walled = (rows: readonly number[], walker = from) =>
      rows.reduce(
        (map, y) => withWall(map, { x: 2, y }, { x: 3, y }),
        openMap(6, 5, [walker, target]),
      );
    const all = [0, 1, 2, 3, 4];

    it('goes round to its side, though the other is nearer', () => {
      const round = { at: { x: 3, y: 2 }, behind: false };
      expect(near(walled([0, 1, 2]), from, target)).toMatchObject(round);
      const beside = mover(2, 1);
      expect(near(walled([0, 1, 2], beside), beside, target)).toMatchObject(round);
    });

    it('stays behind it when there is no way round, and says so', () => {
      const route = near(walled(all), from, target);
      expect(route).toMatchObject({ at: { x: 2, y: 0 }, behind: true });
    });

    it('is beside it when the door between them is open', () => {
      const door = { kind: 'door', state: 'open' } as const;
      const map = withEdge(walled(all), { x: 2, y: 1 }, { x: 3, y: 1 }, door);
      expect(near(map, from, target)).toMatchObject({ at: { x: 2, y: 1 }, behind: false });
    });

    it('is a large one beside it when any of its cells is', () => {
      const large = mover(0, 1, 2);
      const map = walled([1], large);
      expect(near(map, large, target)).toMatchObject({ behind: false });
    });
  });

  it('is beside a large target when one of its cells sees one of the other', () => {
    const [large, target] = [mover(0, 0, 2), pawn('a', 2, 0, 2)];
    const map = [0, 1, 2, 3].reduce(
      (split, x) => withWall(split, { x, y: 0 }, { x, y: 1 }),
      withWall(openMap(4, 2, [large, target]), { x: 1, y: 0 }, { x: 2, y: 0 }),
    );
    expect(near(map, large, target)).toMatchObject({ at: { x: 0, y: 0 }, behind: false });
  });

  it('breaks ties on cost and row by the lowest column', () => {
    const target = pawn('a', 2, 2);
    const route = near(openMap(5, 5, [mover(2, 4), target]), mover(2, 4), target);
    expect(route?.at).toEqual({ x: 1, y: 3 });
  });
});

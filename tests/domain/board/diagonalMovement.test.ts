import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../src/domain/board/edges';
import { findPath } from '../../../src/domain/board/findPath';
import type { Diagonal, GridMap, MapToken } from '../../../src/domain/board/GridMap';
import { buildWorld, canStopAt, checkStep } from '../../../src/domain/board/moveStep';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { context, mover, openMap, withDiagonal, withTerrain } from './moveFixtures';

const step = (map: GridMap, token: MapToken, from: Cell, to: Cell) =>
  checkStep(buildWorld(map, token, srdMovement, context()), from, to, false);

const find = (map: GridMap, token: MapToken, goal: Cell) =>
  findPath(map, token, goal, srdMovement, context());

describe.each<Diagonal>(['backslash', 'slash'])('a cell with a %s wall', (diagonal) => {
  const map = withDiagonal(openMap(5, 5), { x: 2, y: 2 }, diagonal);

  it.each([
    { name: 'from the left', from: { x: 1, y: 2 }, to: { x: 2, y: 2 } },
    { name: 'from the right', from: { x: 3, y: 2 }, to: { x: 2, y: 2 } },
    { name: 'from above', from: { x: 2, y: 1 }, to: { x: 2, y: 2 } },
    { name: 'from below', from: { x: 2, y: 3 }, to: { x: 2, y: 2 } },
  ])('cannot be entered $name, however the wall runs', ({ from, to }) => {
    expect(step(map, mover(from.x, from.y), from, to)).toEqual({
      ok: false,
      reason: 'impassable_terrain',
    });
  });

  it('cannot be entered corner to corner either', () => {
    expect(step(map, mover(1, 1), { x: 1, y: 1 }, { x: 2, y: 2 })).toEqual({
      ok: false,
      reason: 'impassable_terrain',
    });
  });

  it('is not a place to stop', () => {
    const world = buildWorld(map, mover(0, 0), srdMovement, context());
    expect(canStopAt(world, { x: 2, y: 2 })).toBe(false);
    expect(canStopAt(world, { x: 2, y: 3 })).toBe(true);
  });

  it('cannot be crossed in a straight line, so a path goes around it', () => {
    const route = find(map, mover(0, 2), { x: 4, y: 2 });
    expect(route?.path.some(({ x, y }) => x === 2 && y === 2)).toBe(false);
    expect(route?.cost).toBe(20);
  });
});

describe('a step past a diagonal wall', () => {
  it('cannot cut the corner of the cell, on either diagonal of the corner', () => {
    const map = withDiagonal(openMap(5, 5), { x: 2, y: 2 }, 'backslash');
    expect(step(map, mover(3, 1), { x: 3, y: 1 }, { x: 2, y: 1 }).ok).toBe(true);
    expect(step(map, mover(3, 1), { x: 3, y: 1 }, { x: 2, y: 2 }).ok).toBe(false);
    expect(step(map, mover(1, 3), { x: 1, y: 3 }, { x: 2, y: 3 }).ok).toBe(true);
    const other = withDiagonal(openMap(5, 5), { x: 2, y: 1 }, 'slash');
    expect(step(other, mover(3, 1), { x: 3, y: 1 }, { x: 2, y: 2 })).toEqual({
      ok: false,
      reason: 'corner_cut',
    });
    expect(step(other, mover(3, 2), { x: 3, y: 2 }, { x: 2, y: 3 }).ok).toBe(true);
  });

  it('is refused diagonally between the two neighbours that touch the wall only at a corner', () => {
    const map = withDiagonal(openMap(5, 5), { x: 1, y: 1 }, 'backslash');
    expect(step(map, mover(2, 0), { x: 2, y: 0 }, { x: 1, y: 1 })).toMatchObject({ ok: false });
    expect(step(map, mover(1, 0), { x: 1, y: 0 }, { x: 0, y: 1 })).toEqual({
      ok: false,
      reason: 'corner_cut',
    });
  });
});

describe('a run of diagonal walls across the map', () => {
  const wall = (diagonal: Diagonal, flip: boolean): GridMap =>
    Array.from({ length: 5 }, (_, i): Cell => ({ x: i, y: flip ? 4 - i : i })).reduce(
      (map, at) => withDiagonal(map, at, diagonal),
      openMap(5, 5),
    );

  it.each([
    { diagonal: 'backslash' as const, flip: false, from: { x: 4, y: 0 }, to: { x: 0, y: 4 } },
    { diagonal: 'slash' as const, flip: true, from: { x: 0, y: 0 }, to: { x: 4, y: 4 } },
  ])('shuts a creature in on its side of the $diagonal wall', ({ diagonal, flip, from, to }) => {
    const map = wall(diagonal, flip);
    expect(find(map, mover(from.x, from.y), to)).toBeNull();
    expect(find(openMap(5, 5), mover(from.x, from.y), to)).not.toBeNull();
  });

  it('lets it walk all along its own side', () => {
    const map = wall('backslash', false);
    expect(find(map, mover(4, 0), { x: 4, y: 3 })).toEqual({
      path: [
        { x: 4, y: 1 },
        { x: 4, y: 2 },
        { x: 4, y: 3 },
      ],
      cost: 15,
    });
  });
});

describe('a large creature next to a diagonal wall', () => {
  const map = withDiagonal(openMap(6, 6), { x: 3, y: 3 }, 'slash');

  it('cannot stand on a spot whose square covers the cell', () => {
    for (const goal of [
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 2, y: 3 },
      { x: 3, y: 3 },
    ]) {
      expect(find(map, mover(0, 0, 2), goal), `${goal.x},${goal.y}`).toBeNull();
    }
    expect(find(map, mover(0, 0, 2), { x: 4, y: 4 })).not.toBeNull();
  });

  it('does not slip a corner past it either', () => {
    expect(step(map, mover(1, 1, 2), { x: 1, y: 1 }, { x: 2, y: 2 })).toMatchObject({ ok: false });
  });
});

describe('ground that is not a diagonal', () => {
  it('keeps its own rule under a cell with no diagonal', () => {
    const map = withDiagonal(
      withTerrain(openMap(5, 5), { x: 2, y: 2 }, 'difficult'),
      { x: 1, y: 1 },
      'none',
    );
    expect(step(map, mover(1, 2), { x: 1, y: 2 }, { x: 2, y: 2 })).toEqual({ ok: true, feet: 10 });
  });
});

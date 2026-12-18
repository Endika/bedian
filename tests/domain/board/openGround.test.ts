import { describe, expect, test } from 'vitest';
import { openGroundOf } from '../../../src/domain/board/openGround';
import { openMap, withDiagonal, withEdge, withTerrain, withWall } from './moveFixtures';
import { placed, withProps } from './propFixtures';

describe('open ground', () => {
  const map = openMap(6, 6);

  test.each([
    ['normal', true],
    ['difficult', true],
    ['water', false],
    ['impassable', false],
  ] as const)('a cell of %s terrain is standable: %s', (terrain, standable) => {
    expect(openGroundOf(withTerrain(map, { x: 2, y: 2 }, terrain))(1, 2, 2)).toBe(standable);
  });

  test('a cell with a diagonal wall is not', () => {
    expect(openGroundOf(withDiagonal(map, { x: 2, y: 2 }, 'slash'))(1, 2, 2)).toBe(false);
  });

  test('a cell under a prop with no way through is not, and one under a prop that can be crossed is', () => {
    const ground = openGroundOf(withProps(map, [placed('sarcophagus', 2, 2), placed('rug', 4, 4)]));
    expect(ground(1, 2, 2)).toBe(false);
    expect(ground(1, 4, 4)).toBe(true);
  });

  test('a square needs every one of its cells to stand on', () => {
    const rocky = withTerrain(map, { x: 3, y: 3 }, 'impassable');
    const ground = openGroundOf(rocky);
    expect(ground(2, 1, 1)).toBe(true);
    expect(ground(2, 2, 2)).toBe(false);
    expect(ground(2, 3, 2)).toBe(false);
    expect(ground(2, 2, 3)).toBe(false);
  });

  test('a wall inside a square refuses it, whether it lies on its right or below', () => {
    expect(openGroundOf(withWall(map, { x: 1, y: 1 }, { x: 2, y: 1 }))(2, 1, 1)).toBe(false);
    expect(openGroundOf(withWall(map, { x: 1, y: 1 }, { x: 1, y: 2 }))(2, 1, 1)).toBe(false);
    expect(
      openGroundOf(withEdge(map, { x: 1, y: 1 }, { x: 2, y: 1 }, { kind: 'door', state: 'open' }))(
        2,
        1,
        1,
      ),
    ).toBe(false);
  });

  test('a wall on the side of a square is outside it', () => {
    const ground = openGroundOf(withWall(map, { x: 2, y: 1 }, { x: 3, y: 1 }));
    expect(ground(2, 1, 1)).toBe(true);
    expect(openGroundOf(withWall(map, { x: 1, y: 2 }, { x: 1, y: 3 }))(2, 1, 1)).toBe(true);
  });
});

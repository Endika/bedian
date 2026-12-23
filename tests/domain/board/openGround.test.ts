import { describe, expect, test } from 'vitest';
import { openGroundOf } from '../../../src/domain/board/openGround';
import { openMap, withDiagonal, withTerrain } from './moveFixtures';
import { placed, withProps } from './propFixtures';

describe('open ground', () => {
  const map = openMap(6, 6);

  test.each([['normal', true]] as const)(
    'a cell of %s terrain is standable: %s',
    (terrain, standable) => {
      expect(openGroundOf(withTerrain(map, { x: 2, y: 2 }, terrain))(1, 2, 2)).toBe(standable);
    },
  );

  test('a cell with a diagonal wall is not', () => {
    expect(openGroundOf(withDiagonal(map, { x: 2, y: 2 }, 'slash'))(1, 2, 2)).toBe(false);
  });

  test('a cell under a prop with no way through is not, and one under a prop that can be crossed is', () => {
    const ground = openGroundOf(withProps(map, [placed('sarcophagus', 2, 2), placed('rug', 4, 4)]));
    expect(ground(1, 2, 2)).toBe(false);
    expect(ground(1, 4, 4)).toBe(true);
  });
});

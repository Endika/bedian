import { describe, expect, test } from 'vitest';
import { entranceOf } from '../../../src/domain/board/entrance';
import type { Zone, ZoneKind } from '../../../src/domain/board/GridMap';

const WIDTH = 20;

const zone = (
  x: number,
  y: number,
  width: number,
  height: number,
  kind: ZoneKind = 'area',
): Zone => ({
  id: `${x},${y}`,
  kind,
  name: 'Sala',
  dc: null,
  skillId: null,
  cells: Array.from({ length: width * height }, (_, index) => {
    const [dx, dy] = [index % width, Math.floor(index / width)];
    return (y + dy) * WIDTH + x + dx;
  }),
});

const entrance = (...zones: Zone[]) => entranceOf({ width: WIDTH, zones });

describe('the entrance of a map', () => {
  test.each([
    ['left', zone(7, 5, 5, 3), { x: 2, y: 6 }],
    ['right', zone(0, 5, 2, 3), { x: 6, y: 6 }],
    ['top', zone(2, 8, 5, 3), { x: 4, y: 5 }],
    ['bottom', zone(2, 1, 5, 4), { x: 4, y: 7 }],
  ])('is on the %s of the first room when the rest lies across', (_, rest, cell) => {
    expect(entrance(zone(2, 5, 5, 3), rest)).toStrictEqual(cell);
  });

  test('looks at all the other rooms, not only the next one', () => {
    expect(entrance(zone(8, 5, 3, 3), zone(5, 5, 3, 3), zone(11, 5, 9, 3))).toStrictEqual({
      x: 8,
      y: 6,
    });
  });

  test('is an end of the longer side of a map that is one place', () => {
    expect(entrance(zone(1, 1, 12, 4))).toStrictEqual({ x: 1, y: 2 });
    expect(entrance(zone(1, 1, 5, 5))).toStrictEqual({ x: 3, y: 5 });
  });

  test('counts no trap, secret or area without cells', () => {
    const empty = { ...zone(0, 0, 1, 1), cells: [] };
    expect(entrance(zone(15, 0, 3, 3, 'trap'), empty, zone(1, 1, 5, 5))).toStrictEqual({
      x: 3,
      y: 5,
    });
    expect(entrance(zone(1, 1, 3, 3, 'secret'), empty)).toBeNull();
    expect(entrance()).toBeNull();
  });
});

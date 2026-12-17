import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../../src/domain/board/edges';
import type { GridMap } from '../../../../src/domain/board/GridMap';
import { buildOpacity, SIGHT_SCALE } from '../../../../src/domain/board/visibility/opacity';
import { shadowcast } from '../../../../src/domain/board/visibility/shadowcast';
import { openMap } from '../moveFixtures';
import { placed, withProps } from '../propFixtures';

const picture = (map: GridMap, scale: number): string[] => {
  const { columns, rows, pad, stride, opaque } = buildOpacity(map, scale);
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) =>
      opaque[(row + pad) * stride + column + pad] ? '#' : '.',
    ).join(''),
  );
};

const look = (map: GridMap, origin: Cell): Uint8Array =>
  shadowcast(buildOpacity(map, SIGHT_SCALE), origin).slice(0, map.width * map.height);

const at = (seen: Uint8Array, width: number, x: number, y: number): number =>
  seen[y * width + x] as number;

describe('the opacity of a prop that blocks sight', () => {
  it('fills the inside of its cell and leaves its outline open', () => {
    expect(picture(withProps(openMap(3, 3), [placed('column', 1, 1)]), 4)).toEqual([
      '#############',
      '#...........#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#....###....#',
      '#....###....#',
      '#....###....#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#############',
    ]);
  });

  it('fills the seam between the cells of a larger one', () => {
    expect(picture(withProps(openMap(4, 3), [placed('bookshelf', 1, 1)]), 4)).toEqual([
      '#################',
      '#...............#',
      '#...............#',
      '#...............#',
      '#...............#',
      '#....#######....#',
      '#....#######....#',
      '#....#######....#',
      '#...............#',
      '#...............#',
      '#...............#',
      '#...............#',
      '#################',
    ]);
  });

  it('is the same for a prop turned a quarter, on the other axis', () => {
    const upright = picture(withProps(openMap(3, 4), [placed('bookshelf', 1, 1, 90)]), 4);
    const flat = picture(withProps(openMap(4, 3), [placed('bookshelf', 1, 1)]), 4);
    const turn = (rows: string[]) =>
      Array.from({ length: rows[0]?.length ?? 0 }, (_, column) =>
        rows.map((row) => row[column]).join(''),
      );
    expect(upright).toEqual(turn(flat));
  });

  it('lists the cells of the prop as crossed, so that they are seen from beside', () => {
    const map = withProps(openMap(5, 5), [placed('tree', 1, 1), placed('chair', 4, 4)]);
    expect(buildOpacity(map, 4).crossed).toEqual([6, 7, 11, 12]);
  });

  it('changes nothing for a prop that does not block sight, or one that is unknown', () => {
    const open = picture(openMap(5, 5), 4);
    expect(
      picture(withProps(openMap(5, 5), [placed('table', 1, 1), placed('dragon', 3, 3)]), 4),
    ).toEqual(open);
    expect(buildOpacity(withProps(openMap(5, 5), [placed('table', 1, 1)]), 4).crossed).toEqual([]);
  });
});

describe('seeing past a prop that blocks sight', () => {
  const map = withProps(openMap(7, 7), [placed('column', 3, 3)]);

  it('sees the column itself from either side, and what lies right behind it is hidden', () => {
    const left = look(map, { x: 1, y: 3 });
    expect(at(left, 7, 3, 3)).toBe(1);
    expect(at(left, 7, 5, 3)).toBe(0);
    const above = look(map, { x: 3, y: 1 });
    expect(at(above, 7, 3, 3)).toBe(1);
    expect(at(above, 7, 3, 5)).toBe(0);
  });

  it('sees past a prop that does not block sight', () => {
    const table = withProps(openMap(7, 7), [placed('table', 3, 3)]);
    expect(at(look(table, { x: 1, y: 3 }), 7, 5, 3)).toBe(1);
  });

  it('sees the cells of a tree that face the viewer, through their open sides, and not the far corner', () => {
    const tree = withProps(openMap(8, 8), [placed('tree', 3, 3)]);
    const seen = look(tree, { x: 1, y: 3 });
    expect([at(seen, 8, 3, 3), at(seen, 8, 4, 3), at(seen, 8, 3, 4)]).toEqual([1, 1, 1]);
    expect(at(seen, 8, 4, 4)).toBe(0);
    expect(at(seen, 8, 6, 3)).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import type { Edge, GridMap, Terrain } from '../../../../src/domain/board/GridMap';
import {
  blocksSight,
  buildOpacity,
  SIGHT_SCALE,
} from '../../../../src/domain/board/visibility/opacity';
import { deepFreeze } from '../../mechanics/contractHelpers';
import { openMap, withEdge, withTerrain } from '../moveFixtures';
import { drawMap } from './visibilityFixtures';

const tiles = (map: GridMap, scale: number): string[] => {
  const { columns, rows, pad, stride, opaque } = buildOpacity(map, scale);
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) =>
      opaque[(row + pad) * stride + column + pad] ? '#' : '.',
    ).join(''),
  );
};

describe('blocksSight', () => {
  it.each([
    [{ kind: 'none' }, false],
    [{ kind: 'wall' }, true],
    [{ kind: 'window' }, false],
    [{ kind: 'door', state: 'closed' }, true],
    [{ kind: 'door', state: 'locked' }, true],
    [{ kind: 'door', state: 'open' }, false],
    [{ kind: 'secretDoor', state: 'closed' }, true],
    [{ kind: 'secretDoor', state: 'locked' }, true],
    [{ kind: 'secretDoor', state: 'open' }, true],
  ] satisfies [Edge, boolean][])('says %j blocks sight: %s', (edge, blocks) => {
    expect(blocksSight(edge)).toBe(blocks);
  });
});

describe('buildOpacity', () => {
  it('works on a grid four times finer than the cells', () => {
    expect(SIGHT_SCALE).toBe(4);
  });

  it.each([
    [2, 15, 11],
    [4, 29, 21],
  ])(
    'has a tile for each cell, edge and corner at scale %i, and only the frame opaque in an open map',
    (scale, columns, rows) => {
      const opacity = buildOpacity(openMap(7, 5), scale);
      expect([opacity.scale, opacity.columns, opacity.rows]).toEqual([scale, columns, rows]);
      expect(opacity.pad).toBe(columns);
      expect(opacity.stride).toBe(columns + 2 * opacity.pad);
      expect(opacity.opaque).toHaveLength(opacity.stride * (rows + 2 * opacity.pad));
      const picture = tiles(openMap(7, 5), scale);
      expect(picture[0]).toBe('#'.repeat(columns));
      expect(picture.at(-1)).toBe('#'.repeat(columns));
      for (const row of picture.slice(1, -1)) {
        expect(row).toBe(`#${'.'.repeat(columns - 2)}#`);
      }
    },
  );

  it('leaves a margin as wide as the larger side, on a tall map as on a wide one', () => {
    const tall = buildOpacity(openMap(5, 9), 4);
    expect([tall.columns, tall.rows, tall.pad]).toEqual([21, 37, 37]);
  });

  it('surrounds the grid with opaque margin so that nothing beyond it can be read', () => {
    const { opaque, pad, stride, columns, rows } = buildOpacity(openMap(5, 5), 4);
    let open = 0;
    for (let row = 0; row < opaque.length / stride; row++) {
      for (let column = 0; column < stride; column++) {
        const inside =
          row >= pad + 1 && row < pad + rows - 1 && column >= pad + 1 && column < pad + columns - 1;
        expect(opaque[row * stride + column] === 0, `${column}, ${row}`).toBe(inside);
        if (inside) open++;
      }
    }
    expect(open).toBe((columns - 2) * (rows - 2));
  });

  it('makes a wall of the tiles along it, ends included, horizontal or vertical', () => {
    const map = drawMap([
      '       ',
      ' . . . ',
      ' ##    ',
      ' . . . ',
      '       ',
      ' .#. . ',
      '       ',
    ]);
    expect(tiles(map, 2)).toEqual([
      '#######',
      '#.....#',
      '###...#',
      '#.....#',
      '#.#...#',
      '#.#...#',
      '#######',
    ]);
  });

  it('draws a wall as a line of scale + 1 tiles on a finer grid', () => {
    expect(tiles(drawMap(['     ', ' .#. ', '     ']), 4)).toEqual([
      '#########',
      '#...#...#',
      '#...#...#',
      '#...#...#',
      '#########',
    ]);
    const across = tiles(drawMap(['     ', ' . . ', ' #   ', ' . . ', '     ']), 4);
    expect(across[3]).toBe('#.......#');
    expect(across[4]).toBe('#####...#');
    expect(across[5]).toBe('#.......#');
  });

  it('does not add anything for walls on the border of the map', () => {
    const map = drawMap(['#######', '#. . .#', '       ', '#. . .#', '#######']);
    expect(tiles(map, 2)).toEqual(tiles(openMap(3, 2), 2));
  });

  it('makes opaque only what blocks: closed, locked and secret doors, not windows or open doors', () => {
    const map = drawMap(['         ', ' .d.o.l. ', '         ', ' .s.u.~. ', '         ']);
    expect(tiles(map, 2)).toEqual([
      '#########',
      '#.#...#.#',
      '#.#.#.#.#',
      '#.#.#...#',
      '#########',
    ]);
  });

  it('ignores terrain, however impassable', () => {
    const terrains: Terrain[] = ['difficult', 'water', 'impassable'];
    for (const terrain of terrains) {
      const map = withTerrain(openMap(5, 5), { x: 2, y: 2 }, terrain);
      expect(tiles(map, 2)).toEqual(tiles(openMap(5, 5), 2));
    }
  });

  it('reads edges from the map as they are indexed, and leaves the map alone', () => {
    const map = deepFreeze(
      withEdge(openMap(5, 5), { x: 1, y: 2 }, { x: 1, y: 3 }, { kind: 'wall' }),
    );
    expect(tiles(map, 2)[6]).toBe('#.###.....#');
  });
});

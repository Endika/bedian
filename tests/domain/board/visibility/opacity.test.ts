import { describe, expect, it } from 'vitest';
import type { Edge, GridMap } from '../../../../src/domain/board/GridMap';
import {
  blocksSight,
  buildOpacity,
  SIGHT_SCALE,
} from '../../../../src/domain/board/visibility/opacity';
import { openMap } from '../moveFixtures';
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

  it.each([[2, 15, 11]])(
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
});

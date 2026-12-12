import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import {
  eraseEdge,
  paintEdge,
  paintTerrain,
  resizeMap,
  sameEdge,
  toggleFog,
} from '../../../../src/application/board/editor/EditorCommand';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import {
  horizontalCount,
  horizontalIndex,
  NO_EDGE,
  verticalCount,
  verticalIndex,
} from '../../../../src/domain/board/edges';
import type { Edge, GridMap, Terrain } from '../../../../src/domain/board/GridMap';
import { randomMap, simpleMap } from '../../../domain/board/mapFixtures';

const wall: Edge = { kind: 'wall' };
const at = (map: GridMap, axis: 'horizontal' | 'vertical', index: number): Edge =>
  map.edges[axis][index] as Edge;

describe('blankMap', () => {
  test('is a valid empty map with fog', () => {
    const map = blankMap(7, 9);
    expect(() => assertGridMap(map)).not.toThrow();
    expect(map.fog).toBe(true);
    expect(map.background).toBeNull();
    expect(map.edges.horizontal).toHaveLength(horizontalCount(7, 9));
    expect(map.edges.vertical).toHaveLength(verticalCount(7, 9));
    expect(map.terrain.every((cell) => cell === 'normal')).toBe(true);
    expect(map.edges.horizontal.every((edge) => edge === NO_EDGE)).toBe(true);
  });
});

describe('sameEdge', () => {
  test('compares kind and door state', () => {
    expect(sameEdge(wall, { kind: 'wall' })).toBe(true);
    expect(sameEdge(wall, { kind: 'window' })).toBe(false);
    expect(sameEdge({ kind: 'door', state: 'open' }, { kind: 'door', state: 'open' })).toBe(true);
    expect(sameEdge({ kind: 'door', state: 'open' }, { kind: 'door', state: 'locked' })).toBe(
      false,
    );
    expect(sameEdge({ kind: 'door', state: 'open' }, { kind: 'secretDoor', state: 'open' })).toBe(
      false,
    );
    expect(sameEdge(wall, { kind: 'door', state: 'open' })).toBe(false);
    expect(sameEdge({ kind: 'door', state: 'open' }, wall)).toBe(false);
  });
});

describe('paintEdge', () => {
  const map = blankMap(5, 5);

  test.each([
    { kind: 'wall' },
    { kind: 'window' },
    { kind: 'door', state: 'closed' },
    { kind: 'door', state: 'open' },
    { kind: 'door', state: 'locked' },
    { kind: 'secretDoor', state: 'closed' },
  ] satisfies Edge[])('paints $kind on a horizontal edge without touching the rest', (edge) => {
    const next = paintEdge(map, { axis: 'horizontal', index: 7 }, edge);
    expect(at(next, 'horizontal', 7)).toEqual(edge);
    expect(next.edges.horizontal.filter((e) => e !== NO_EDGE)).toHaveLength(1);
    expect(next.edges.vertical).toBe(map.edges.vertical);
    expect(map.edges.horizontal[7]).toBe(NO_EDGE);
  });

  test('paints a vertical edge', () => {
    const next = paintEdge(map, { axis: 'vertical', index: 4 }, wall);
    expect(at(next, 'vertical', 4)).toEqual(wall);
    expect(next.edges.horizontal).toBe(map.edges.horizontal);
  });

  test('paints the outer border: first and last of each axis', () => {
    const last = horizontalCount(5, 5) - 1;
    expect(at(paintEdge(map, { axis: 'horizontal', index: 0 }, wall), 'horizontal', 0)).toEqual(
      wall,
    );
    expect(
      at(paintEdge(map, { axis: 'horizontal', index: last }, wall), 'horizontal', last),
    ).toEqual(wall);
    const lastV = verticalCount(5, 5) - 1;
    expect(at(paintEdge(map, { axis: 'vertical', index: 0 }, wall), 'vertical', 0)).toEqual(wall);
    expect(at(paintEdge(map, { axis: 'vertical', index: lastV }, wall), 'vertical', lastV)).toEqual(
      wall,
    );
  });

  test('ignores addresses outside the map', () => {
    expect(paintEdge(map, { axis: 'horizontal', index: -1 }, wall)).toBe(map);
    expect(paintEdge(map, { axis: 'horizontal', index: horizontalCount(5, 5) }, wall)).toBe(map);
    expect(paintEdge(map, { axis: 'vertical', index: verticalCount(5, 5) }, wall)).toBe(map);
    expect(paintEdge(map, { axis: 'vertical', index: 1.5 }, wall)).toBe(map);
  });

  test('painting what is already there returns the same map', () => {
    const next = paintEdge(map, { axis: 'vertical', index: 2 }, wall);
    expect(paintEdge(next, { axis: 'vertical', index: 2 }, wall)).toBe(next);
    expect(paintEdge(map, { axis: 'vertical', index: 2 }, NO_EDGE)).toBe(map);
  });

  test('changing the door state replaces the edge', () => {
    const closed = paintEdge(
      map,
      { axis: 'vertical', index: 2 },
      { kind: 'door', state: 'closed' },
    );
    const open = paintEdge(closed, { axis: 'vertical', index: 2 }, { kind: 'door', state: 'open' });
    expect(open).not.toBe(closed);
    expect(at(open, 'vertical', 2)).toEqual({ kind: 'door', state: 'open' });
  });

  test('keeps the rest of the map', () => {
    const base = simpleMap();
    const next = paintEdge(base, { axis: 'horizontal', index: 0 }, wall);
    expect({ ...next, edges: base.edges }).toEqual(base);
  });
});

describe('eraseEdge', () => {
  test('puts nothing back', () => {
    const map = blankMap(5, 5);
    const drawn = paintEdge(map, { axis: 'horizontal', index: 3 }, wall);
    expect(at(eraseEdge(drawn, { axis: 'horizontal', index: 3 }), 'horizontal', 3)).toEqual(
      NO_EDGE,
    );
    expect(eraseEdge(map, { axis: 'horizontal', index: 3 })).toBe(map);
  });
});

describe('paintTerrain', () => {
  const map = blankMap(6, 5);
  const painted = (next: GridMap): number[] =>
    next.terrain.flatMap((t, i) => (t === 'water' ? [i] : []));

  test('paints one cell', () => {
    expect(painted(paintTerrain(map, { x: 2, y: 3 }, 'water', 1))).toEqual([3 * 6 + 2]);
  });

  test('paints a 3 by 3 square centred on the cell', () => {
    expect(painted(paintTerrain(map, { x: 2, y: 2 }, 'water', 3))).toEqual([
      7, 8, 9, 13, 14, 15, 19, 20, 21,
    ]);
  });

  test('cuts the brush at every border of the map', () => {
    expect(painted(paintTerrain(map, { x: 0, y: 0 }, 'water', 3))).toEqual([0, 1, 6, 7]);
    expect(painted(paintTerrain(map, { x: 5, y: 4 }, 'water', 3))).toEqual([22, 23, 28, 29]);
    expect(painted(paintTerrain(map, { x: 5, y: 0 }, 'water', 3))).toEqual([4, 5, 10, 11]);
    expect(painted(paintTerrain(map, { x: 0, y: 4 }, 'water', 3))).toEqual([18, 19, 24, 25]);
  });

  test('a cell outside the map paints nothing', () => {
    for (const cell of [
      { x: -1, y: 0 },
      { x: 0, y: -1 },
      { x: 6, y: 0 },
      { x: 0, y: 5 },
      { x: 1.5, y: 1 },
      { x: 1, y: 1.5 },
    ]) {
      expect(paintTerrain(map, cell, 'water', 3)).toBe(map);
    }
  });

  test('painting the same terrain returns the same map', () => {
    expect(paintTerrain(map, { x: 1, y: 1 }, 'normal', 3)).toBe(map);
    const once = paintTerrain(map, { x: 1, y: 1 }, 'water', 1);
    expect(paintTerrain(once, { x: 1, y: 1 }, 'water', 1)).toBe(once);
  });

  test('a brush that overlaps old paint changes only the new cells', () => {
    const once = paintTerrain(map, { x: 1, y: 1 }, 'water', 1);
    const twice = paintTerrain(once, { x: 1, y: 1 }, 'water', 3);
    expect(twice).not.toBe(once);
    expect(painted(twice)).toHaveLength(9);
  });

  test('does not alter the original', () => {
    paintTerrain(map, { x: 1, y: 1 }, 'water', 3);
    expect(map.terrain.every((t) => t === 'normal')).toBe(true);
  });

  test.each(['difficult', 'impassable'] as Terrain[])('paints %s', (terrain) => {
    expect(paintTerrain(map, { x: 0, y: 0 }, terrain, 1).terrain[0]).toBe(terrain);
  });
});

describe('toggleFog', () => {
  test('flips and flips back', () => {
    const map = blankMap(5, 5);
    const off = toggleFog(map);
    expect(off.fog).toBe(false);
    expect(toggleFog(off).fog).toBe(true);
    expect(map.fog).toBe(true);
  });
});

describe('resizeMap', () => {
  test('growing keeps the content and adds empty space', () => {
    const base = paintEdge(
      paintTerrain(blankMap(5, 5), { x: 4, y: 4 }, 'water', 1),
      { axis: 'horizontal', index: horizontalIndex(5, 4, 5) },
      wall,
    );
    const next = resizeMap(base, 8, 7);
    expect(next.width).toBe(8);
    expect(next.height).toBe(7);
    expect(next.terrain[4 * 8 + 4]).toBe('water');
    expect(next.terrain.filter((t) => t === 'water')).toHaveLength(1);
    expect(at(next, 'horizontal', horizontalIndex(8, 4, 5))).toEqual(wall);
    expect(next.edges.horizontal.filter((e) => e !== NO_EDGE)).toHaveLength(1);
    expect(next.terrain).toHaveLength(56);
    expect(next.edges.horizontal).toHaveLength(horizontalCount(8, 7));
    expect(next.edges.vertical).toHaveLength(verticalCount(8, 7));
    expect(() => assertGridMap(next)).not.toThrow();
  });

  test('new cells are normal terrain and never borrow from the next row', () => {
    const base = { ...blankMap(5, 5), terrain: Array.from({ length: 25 }, (): Terrain => 'water') };
    const next = resizeMap(base, 7, 7);
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        expect(next.terrain[y * 7 + x]).toBe(x < 5 && y < 5 ? 'water' : 'normal');
      }
    }
  });

  test('keeps the vertical edges where they were', () => {
    const base = paintEdge(
      blankMap(5, 5),
      { axis: 'vertical', index: verticalIndex(5, 5, 2) },
      wall,
    );
    const next = resizeMap(base, 6, 5);
    expect(at(next, 'vertical', verticalIndex(6, 5, 2))).toEqual(wall);
    expect(next.edges.vertical.filter((e) => e !== NO_EDGE)).toHaveLength(1);
  });

  test('shrinking to the minimum 5 by 5 drops what falls outside', () => {
    let base = blankMap(9, 8);
    base = paintTerrain(base, { x: 4, y: 4 }, 'water', 1);
    base = paintTerrain(base, { x: 5, y: 4 }, 'difficult', 1);
    base = paintTerrain(base, { x: 4, y: 5 }, 'difficult', 1);
    base = paintEdge(base, { axis: 'horizontal', index: horizontalIndex(9, 2, 1) }, wall);
    base = paintEdge(base, { axis: 'horizontal', index: horizontalIndex(9, 5, 1) }, wall);
    base = paintEdge(base, { axis: 'vertical', index: verticalIndex(9, 1, 7) }, wall);
    base = paintEdge(base, { axis: 'vertical', index: verticalIndex(9, 5, 2) }, wall);
    const next = resizeMap(base, 5, 5);
    expect(next.terrain).toHaveLength(25);
    expect(next.terrain.filter((t) => t !== 'normal')).toEqual(['water']);
    expect(next.terrain[4 * 5 + 4]).toBe('water');
    expect(at(next, 'horizontal', horizontalIndex(5, 2, 1))).toEqual(wall);
    expect(next.edges.horizontal.filter((e) => e !== NO_EDGE)).toHaveLength(1);
    expect(at(next, 'vertical', verticalIndex(5, 5, 2))).toEqual(wall);
    expect(next.edges.vertical.filter((e) => e !== NO_EDGE)).toHaveLength(1);
    expect(() => assertGridMap(next)).not.toThrow();
  });

  test('grows to the maximum 60 by 60', () => {
    const next = resizeMap(blankMap(5, 5), 60, 60);
    expect(next.width).toBe(60);
    expect(next.height).toBe(60);
    expect(next.terrain).toHaveLength(3600);
    expect(() => assertGridMap(next)).not.toThrow();
  });

  test('refuses sizes out of range or not whole', () => {
    const map = blankMap(10, 10);
    for (const [w, h] of [
      [4, 10],
      [10, 4],
      [61, 10],
      [10, 61],
      [10.5, 10],
      [10, 10.5],
      [Number.NaN, 10],
    ] as const) {
      expect(resizeMap(map, w, h)).toBe(map);
    }
  });

  test('the same size is the same map; one side alone changes', () => {
    const map = blankMap(10, 10);
    expect(resizeMap(map, 10, 10)).toBe(map);
    expect(resizeMap(map, 11, 10)).not.toBe(map);
    expect(resizeMap(map, 10, 11)).not.toBe(map);
  });

  test('re-indexes zones and drops the ones left with no cells', () => {
    const base = {
      ...blankMap(8, 8),
      zones: [
        {
          id: 'a',
          kind: 'trap',
          name: 'A',
          dc: null,
          skillId: null,
          cells: [0, 9, 7, 63, 4 * 8 + 4],
        },
        { id: 'b', kind: 'area', name: 'B', dc: null, skillId: null, cells: [7, 63] },
      ],
    } satisfies GridMap;
    const next = resizeMap(base, 5, 5);
    expect(next.zones).toEqual([
      { id: 'a', kind: 'trap', name: 'A', dc: null, skillId: null, cells: [0, 6, 24] },
    ]);
    expect(() => assertGridMap(next)).not.toThrow();
  });

  test('a zone cell in a column or row that is cut is dropped, one at the new edge stays', () => {
    const zone = (cells: number[]) => ({
      id: 'z',
      kind: 'area' as const,
      name: 'Z',
      dc: null,
      skillId: null,
      cells,
    });
    const base = { ...blankMap(8, 8), zones: [zone([5, 4, 0, 4 * 8, 5 * 8 + 1, 7 * 8 + 7])] };
    const narrower = resizeMap(base, 5, 8);
    expect(narrower.zones[0]?.cells).toEqual([4, 0, 20, 26]);
    const shorter = resizeMap(base, 8, 5);
    expect(shorter.zones[0]?.cells).toEqual([5, 4, 0, 32]);
    expect(resizeMap({ ...blankMap(8, 8), zones: [zone([5])] }, 5, 8).zones).toEqual([]);
  });

  test('drops tokens that no longer fit and frees the lights they carried', () => {
    const token = (id: string, x: number, y: number, size: number) => ({
      id,
      x,
      y,
      size,
      category: size === 1 ? ('medium' as const) : ('large' as const),
      label: id,
      kind: 'npc' as const,
      ownerId: null,
    });
    const light = (x: number, y: number, tokenId: string | null) => ({
      x,
      y,
      brightFeet: 10,
      dimFeet: 10,
      color: '#ffffff',
      flicker: 'none' as const,
      tokenId,
    });
    const base = {
      ...blankMap(8, 8),
      tokens: [
        token('in', 0, 0, 1),
        token('edge', 3, 3, 2),
        token('big', 4, 4, 2),
        token('out', 6, 6, 1),
      ],
      lights: [
        light(0, 0, 'in'),
        light(4, 4, 'big'),
        light(5, 2, null),
        light(2, 5, null),
        light(1, 1, 'out'),
      ],
    } satisfies GridMap;
    const next = resizeMap(base, 5, 5);
    expect(next.tokens.map((t) => t.id)).toEqual(['in', 'edge']);
    expect(next.lights).toEqual([light(0, 0, 'in'), light(4, 4, null), light(1, 1, null)]);
    expect(() => assertGridMap(next)).not.toThrow();
  });

  test('a token that sticks out only below or only to the right is dropped', () => {
    const token = (id: string, x: number, y: number) => ({
      id,
      x,
      y,
      size: 2,
      category: 'large' as const,
      label: id,
      kind: 'npc' as const,
      ownerId: null,
    });
    const base = {
      ...blankMap(8, 8),
      tokens: [token('below', 0, 4), token('right', 4, 0), token('fits', 3, 3)],
    } satisfies GridMap;
    expect(resizeMap(base, 5, 5).tokens.map((t) => t.id)).toEqual(['fits']);
    expect(resizeMap(base, 8, 5).tokens.map((t) => t.id)).toEqual(['right', 'fits']);
  });

  test('keeps everything else of a random map valid', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const map = randomMap(seed);
      const next = resizeMap(map, Math.max(5, map.width - 3), Math.min(60, map.height + 4));
      expect(() => assertGridMap(next)).not.toThrow();
      expect(next.fog).toBe(map.fog);
      expect(next.background).toEqual(map.background);
    }
  });
});

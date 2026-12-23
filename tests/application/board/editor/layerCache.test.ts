import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { placeLight } from '../../../../src/application/board/editor/commands/lights';
import { paintEdge, paintTerrain } from '../../../../src/application/board/editor/commands/paint';
import { placeToken } from '../../../../src/application/board/editor/commands/tokens';
import { createZone, updateZone } from '../../../../src/application/board/editor/commands/zones';
import {
  CACHE_BUDGET,
  CACHE_MAX_SIDE,
  cachePlan,
  changedCells,
  exposedCells,
  type LayerInputs,
  refreshOf,
  staticLayerKey,
} from '../../../../src/application/board/editor/layerCache';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';
import type { GridMap, MapToken, PlacedProp } from '../../../../src/domain/board/GridMap';

describe('cachePlan', () => {
  test('the pixel ratio multiplies each side', () => {
    expect(cachePlan({ width: 60, height: 10 }, 40, 2)).toBe('window');
    expect(cachePlan({ width: 10, height: 60 }, 40, 2)).toBe('window');
    expect(cachePlan({ width: 30, height: 30 }, 40, 2)).toBe('map');
  });

  test('the limits are 8 million pixels and 4096 a side', () => {
    expect([CACHE_BUDGET, CACHE_MAX_SIDE]).toEqual([8_000_000, 4096]);
  });

  test('the whole map while it fits the budget, the window past it', () => {
    expect(cachePlan({ width: 60, height: 60 }, 16, 2)).toBe('map');
    expect(cachePlan({ width: 50, height: 50 }, 40, 1)).toBe('map');
    expect(cachePlan({ width: 60, height: 60 }, 48, 1)).toBe('window');
    expect(cachePlan({ width: 60, height: 60 }, 40, 2)).toBe('window');
  });

  test('exactly the budget still fits', () => {
    expect(cachePlan({ width: 2000, height: 4000 }, 1, 1)).toBe('map');
    expect(cachePlan({ width: 2000, height: 4001 }, 1, 1)).toBe('window');
  });

  test('a side past 4096 is the window, however small the area', () => {
    expect(cachePlan({ width: 4096, height: 1 }, 1, 1)).toBe('map');
    expect(cachePlan({ width: 1, height: 4096 }, 1, 1)).toBe('map');
    expect(cachePlan({ width: 4097, height: 1 }, 1, 1)).toBe('window');
    expect(cachePlan({ width: 1, height: 4097 }, 1, 1)).toBe('window');
  });
});

const ASSET = '0b3f8e1c-5a7d-4c26-9e41-7d2a6f10b3c8';
const map = blankMap(10, 8);
const inputs: LayerInputs = {
  map,
  view: { cellPx: 32, x: 10, y: 20 },
  screen: { width: 800, height: 600 },
  pixelRatio: 2,
  theme: 0,
  edgeFocus: false,
  background: null,
};
const key = (over: Partial<LayerInputs>, plan: 'map' | 'window' = 'map') =>
  staticLayerKey({ ...inputs, ...over }, plan);
const H = (x: number, y: number) =>
  ({ axis: 'horizontal', index: horizontalIndex(10, x, y) }) as const;
const V = (x: number, y: number) => ({ axis: 'vertical', index: verticalIndex(10, x, y) }) as const;
const part = (column0: number, column1: number, row0: number, row1: number) => ({
  kind: 'part',
  cells: { column0, column1, row0, row1 },
});

describe('staticLayerKey', () => {
  test('the frame is the plan, zoom, ratio and colours, and where the map sits for a window', () => {
    expect(key({})).toEqual({ frame: ['map', 32, 2, 0, false], map, background: null });
    expect(key({}, 'window')).toEqual({
      frame: ['window', 32, 2, 0, false, 10, 20, 800, 600],
      map,
      background: null,
    });
  });

  test('keeps the picture it was given', () => {
    const picture = { name: 'picture' };
    expect(key({ background: picture }).background).toBe(picture);
  });
});

describe('refreshOf', () => {
  test('nothing drawn yet needs everything', () => {
    expect(refreshOf(null, key({}))).toEqual({ kind: 'all' });
  });

  test('the same map in the same frame needs nothing, even with other parts of the map changed', () => {
    expect(refreshOf(key({}), key({}))).toEqual({ kind: 'none' });
    expect(refreshOf(key({}), key({ map: { ...map, fog: false } }))).toEqual({
      kind: 'none',
    });
  });

  test('a new frame needs everything', () => {
    const changes: Partial<LayerInputs>[] = [
      { view: { cellPx: 33, x: 10, y: 20 } },
      { pixelRatio: 1 },
      { theme: 1 },
      { edgeFocus: true },
    ];
    for (const change of changes) expect(refreshOf(key({}), key(change))).toEqual({ kind: 'all' });
    expect(refreshOf(key({}), key({}, 'window'))).toEqual({ kind: 'all' });
    expect(
      refreshOf(
        { frame: ['map', 1], map, background: null },
        { frame: ['map', 2], map, background: null },
      ),
    ).toEqual({
      kind: 'all',
    });
  });

  test('a pan or a resize needs nothing for a cache of the whole map', () => {
    for (const change of [
      { view: { cellPx: 32, x: 50, y: 20 } },
      { view: { cellPx: 32, x: 10, y: 60 } },
      { screen: { width: 900, height: 600 } },
      { screen: { width: 800, height: 700 } },
    ]) {
      expect(refreshOf(key({}), key(change))).toEqual({ kind: 'none' });
    }
  });

  test('a frame that only grew needs everything', () => {
    expect(
      refreshOf(
        { frame: ['map', 1], map, background: null },
        { frame: ['map', 1, 2], map, background: null },
      ),
    ).toEqual({
      kind: 'all',
    });
  });

  test('a cache is not walked for the parts of the map that stayed the same objects', () => {
    const reads: string[] = [];
    const watched = <T extends object>(name: string, value: T): T =>
      new Proxy(value, {
        get(target, property, receiver) {
          reads.push(name);
          return Reflect.get(target, property, receiver);
        },
      });
    const before: GridMap = {
      ...map,
      terrain: watched('terrain', map.terrain),
      floor: watched('floor', map.floor),
      diagonals: watched('diagonals', map.diagonals),
      props: watched('props', [] as PlacedProp[]),
      edges: {
        horizontal: watched('horizontal', map.edges.horizontal),
        vertical: watched('vertical', map.edges.vertical),
      },
      zones: watched('zones', map.zones),
    };
    expect(refreshOf(key({ map: before }), key({ map: { ...before, fog: false } }))).toEqual({
      kind: 'none',
    });
    expect(reads).toEqual([]);
  });

  test('the box covers every changed cell, however far apart', () => {
    const apart = paintTerrain(
      paintTerrain(map, { x: 2, y: 2 }, 'water', 1),
      { x: 6, y: 5 },
      'water',
      1,
    );
    expect(refreshOf(key({}), key({ map: apart }))).toEqual(part(1, 8, 1, 7));
  });

  test('a pan moves a cache of the window; a resize, or a pan with the map changed, needs everything', () => {
    const window = (over: Partial<LayerInputs>) => key(over, 'window');
    expect(refreshOf(window({}), window({ view: { cellPx: 32, x: 50, y: 20 } }))).toEqual({
      kind: 'shift',
      dx: 40,
      dy: 0,
    });
    expect(refreshOf(window({}), window({ view: { cellPx: 32, x: 4, y: -5 } }))).toEqual({
      kind: 'shift',
      dx: -6,
      dy: -25,
    });
    expect(refreshOf(window({}), window({ screen: { width: 900, height: 600 } }))).toEqual({
      kind: 'all',
    });
    expect(refreshOf(window({}), window({ screen: { width: 800, height: 700 } }))).toEqual({
      kind: 'all',
    });
    const painted = paintTerrain(map, { x: 4, y: 3 }, 'water', 1);
    expect(
      refreshOf(window({}), window({ map: painted, view: { cellPx: 32, x: 50, y: 20 } })),
    ).toEqual({ kind: 'all' });
    expect(refreshOf(window({}), window({ view: { cellPx: 32, x: 50, y: 20 }, theme: 1 }))).toEqual(
      { kind: 'all' },
    );
  });

  test('hiding or showing the grid needs everything, standing still or after a pan', () => {
    const hidden = { ...map, gridShown: false };
    expect(refreshOf(key({}), key({ map: hidden }))).toEqual({ kind: 'all' });
    expect(refreshOf(key({ map: hidden }), key({}))).toEqual({ kind: 'all' });
    const window = (over: Partial<LayerInputs>) => key(over, 'window');
    expect(
      refreshOf(window({}), window({ map: hidden, view: { cellPx: 32, x: 50, y: 20 } })),
    ).toEqual({ kind: 'all' });
  });

  test('hiding or showing the walls needs everything, standing still or after a pan', () => {
    const hidden = { ...map, wallsShown: false };
    expect(refreshOf(key({}), key({ map: hidden }))).toEqual({ kind: 'all' });
    expect(refreshOf(key({ map: hidden }), key({}))).toEqual({ kind: 'all' });
    const window = (over: Partial<LayerInputs>) => key(over, 'window');
    expect(
      refreshOf(window({}), window({ map: hidden, view: { cellPx: 32, x: 50, y: 20 } })),
    ).toEqual({ kind: 'all' });
  });

  test('another picture needs everything, even with nothing else changed', () => {
    const first = { name: 'first' };
    expect(refreshOf(key({ background: first }), key({ background: first }))).toEqual({
      kind: 'none',
    });
    expect(refreshOf(key({ background: null }), key({ background: first }))).toEqual({
      kind: 'all',
    });
    expect(refreshOf(key({ background: first }), key({ background: null }))).toEqual({
      kind: 'all',
    });
    expect(refreshOf(key({ background: first }), key({ background: { name: 'first' } }))).toEqual({
      kind: 'all',
    });
  });

  test('a grid or a background of the map that changed needs everything, not the cells of the rest', () => {
    const grid = { ...map, grid: { ...map.grid, offsetX: 3 } };
    expect(refreshOf(key({}), key({ map: grid }))).toEqual({ kind: 'all' });
    const picture = { ...map, background: { assetId: ASSET } };
    expect(refreshOf(key({}), key({ map: picture }))).toEqual({ kind: 'all' });
  });

  test('a pan with any still part of the map changed needs everything', () => {
    const window = (over: Partial<LayerInputs>) => key(over, 'window');
    const panned = { cellPx: 32, x: 50, y: 20 };
    const changes: Record<string, GridMap> = {
      width: { ...map, width: 11 },
      height: { ...map, height: 9 },
      terrain: { ...map, terrain: [...map.terrain] },
      floor: { ...map, floor: [...map.floor] },
      diagonals: { ...map, diagonals: [...map.diagonals] },
      props: { ...map, props: [] },
      edges: { ...map, edges: { ...map.edges } },
      zones: { ...map, zones: [...map.zones] },
      tokens: { ...map, tokens: [...map.tokens] },
      lights: { ...map, lights: [...map.lights] },
      grid: { ...map, grid: { ...map.grid } },
      background: { ...map, background: { assetId: ASSET } },
    };
    for (const changed of Object.values(changes)) {
      expect(refreshOf(window({}), window({ map: changed, view: panned }))).toEqual({
        kind: 'all',
      });
    }
    expect(refreshOf(window({}), window({ map: { ...map }, view: panned }))).toEqual({
      kind: 'shift',
      dx: 40,
      dy: 0,
    });
  });

  test('a new size needs everything', () => {
    const wider = { ...blankMap(11, 8) };
    expect(refreshOf(key({}), key({ map: wider }))).toEqual({ kind: 'all' });
    const taller = { ...blankMap(10, 9) };
    expect(refreshOf(key({}), key({ map: taller }))).toEqual({ kind: 'all' });
  });

  test('a painted cell needs its box, one cell wider on each side', () => {
    const painted = paintTerrain(map, { x: 4, y: 3 }, 'water', 1);
    expect(refreshOf(key({}), key({ map: painted }))).toEqual(part(3, 6, 2, 5));
  });

  test('the box is clipped to the map', () => {
    const corner = paintTerrain(map, { x: 0, y: 0 }, 'water', 1);
    expect(refreshOf(key({}), key({ map: corner }))).toEqual(part(0, 2, 0, 2));
    const far = paintTerrain(map, { x: 9, y: 7 }, 'water', 1);
    expect(refreshOf(key({}), key({ map: far }))).toEqual(part(8, 10, 6, 8));
  });

  test('a change that leaves every cell as it was needs nothing', () => {
    const same = { ...map, terrain: [...map.terrain] };
    expect(refreshOf(key({}), key({ map: same }))).toEqual({ kind: 'none' });
  });
});

describe('exposedCells', () => {
  const view = { cellPx: 10, x: -100, y: -50 };
  const screen = { width: 200, height: 100 };
  const big = { width: 100, height: 100 };

  test('a pan to the right shows a column on the left; to the left, one on the right', () => {
    expect(exposedCells(view, screen, big, 15, 0)).toEqual([
      { column0: 10, column1: 12, row0: 5, row1: 15 },
    ]);
    expect(exposedCells(view, screen, big, -15, 0)).toEqual([
      { column0: 28, column1: 30, row0: 5, row1: 15 },
    ]);
  });

  test('a pan down shows a row at the top; up, one at the bottom; both at once, both strips', () => {
    expect(exposedCells(view, screen, big, 0, 5)).toEqual([
      { column0: 10, column1: 30, row0: 5, row1: 6 },
    ]);
    expect(exposedCells(view, screen, big, 0, -5)).toEqual([
      { column0: 10, column1: 30, row0: 14, row1: 15 },
    ]);
    expect(exposedCells(view, screen, big, 15, -5)).toHaveLength(2);
  });

  test('a pan of a few pixels, over a view that sits off the cell grid, shows only its own strip', () => {
    const off = { cellPx: 10, x: -105, y: -55 };
    expect(exposedCells(off, screen, big, 0, 0)).toEqual([]);
    expect(exposedCells(off, screen, big, 3, 0)).toEqual([
      { column0: 10, column1: 11, row0: 5, row1: 16 },
    ]);
    expect(exposedCells(off, screen, big, -3, 0)).toEqual([
      { column0: 30, column1: 31, row0: 5, row1: 16 },
    ]);
    expect(exposedCells(off, screen, big, 0, 3)).toEqual([
      { column0: 10, column1: 31, row0: 5, row1: 6 },
    ]);
    expect(exposedCells(off, screen, big, 0, -3)).toEqual([
      { column0: 10, column1: 31, row0: 15, row1: 16 },
    ]);
  });

  test('a strip that ends where the map starts, or starts where it ends, is left out', () => {
    expect(exposedCells({ cellPx: 10, x: 25, y: 0 }, screen, big, 20, 0)).toEqual([]);
    expect(exposedCells({ cellPx: 10, x: 0, y: 25 }, screen, big, 0, 20)).toEqual([]);
    expect(
      exposedCells({ cellPx: 10, x: -85, y: 0 }, screen, { width: 27, height: 100 }, -15, 0),
    ).toEqual([]);
    expect(
      exposedCells({ cellPx: 10, x: 0, y: -85 }, screen, { width: 100, height: 17 }, 0, -15),
    ).toEqual([]);
  });

  test('strips off the map are left out', () => {
    const corner = { cellPx: 10, x: 30, y: 30 };
    expect(exposedCells(corner, screen, big, 20, 20)).toEqual([]);
    expect(exposedCells(view, screen, { width: 20, height: 100 }, -15, 0)).toEqual([]);
    expect(exposedCells(view, screen, { width: 100, height: 10 }, 0, -5)).toEqual([]);
  });
});

describe('changedCells', () => {
  test('a different size cannot be compared', () => {
    expect(changedCells(map, blankMap(11, 8))).toBeNull();
    expect(changedCells(map, blankMap(10, 9))).toBeNull();
    const same = { grid: map.grid, background: map.background };
    expect(changedCells(map, { ...blankMap(11, 8), ...same })).toBeNull();
    expect(changedCells(map, { ...blankMap(10, 9), ...same })).toBeNull();
  });

  test('a new grid or background touches every cell, so the cells cannot be listed', () => {
    expect(changedCells(map, { ...map, grid: { ...map.grid, cellPx: 65 } })).toBeNull();
    expect(changedCells(map, { ...map, background: { assetId: ASSET } })).toBeNull();
    expect(changedCells(map, { ...map, grid: map.grid, background: map.background })).toEqual([]);
  });

  test('terrain: the cells painted', () => {
    const painted = paintTerrain(map, { x: 2, y: 1 }, 'difficult', 1);
    expect(changedCells(map, painted)).toEqual([{ x: 2, y: 1 }]);
  });

  test('floor: the cells that got or lost a material', () => {
    const painted = {
      ...map,
      floor: map.floor.map((m, i) => (i === map.width * 1 + 2 ? 'grass' : m)),
    };
    expect(changedCells(map, painted)).toEqual([{ x: 2, y: 1 }]);
    expect(changedCells(painted, map)).toEqual([{ x: 2, y: 1 }]);
    expect(changedCells(painted, { ...painted, floor: [...painted.floor] })).toEqual([]);
  });

  test('diagonals: the cells that got, lost or changed one', () => {
    const crossed = {
      ...map,
      diagonals: map.diagonals.map((d, i) => (i === map.width * 1 + 2 ? ('slash' as const) : d)),
    };
    expect(changedCells(map, crossed)).toEqual([{ x: 2, y: 1 }]);
    expect(changedCells(crossed, map)).toEqual([{ x: 2, y: 1 }]);
    expect(changedCells(crossed, { ...crossed, diagonals: [...crossed.diagonals] })).toEqual([]);
  });

  test('props: the cells of the ones that came, went or were replaced, turned ones included', () => {
    const chair = { id: 'a', propId: 'chair', x: 1, y: 1, rotation: 0 } as const;
    const bed = { id: 'b', propId: 'bed', x: 3, y: 2, rotation: 90 } as const;
    const furnished = { ...map, props: [chair, bed] };
    expect(changedCells(map, furnished)).toEqual([
      { x: 1, y: 1 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
    ]);
    expect(changedCells(furnished, map)).toEqual([
      { x: 1, y: 1 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
    ]);
    expect(changedCells(furnished, { ...furnished, props: [chair] })).toEqual([
      { x: 3, y: 2 },
      { x: 4, y: 2 },
    ]);
    const moved = { ...bed, x: 0 };
    expect(changedCells(furnished, { ...furnished, props: [chair, moved] })).toEqual([
      { x: 3, y: 2 },
      { x: 4, y: 2 },
      { x: 0, y: 2 },
      { x: 1, y: 2 },
    ]);
    expect(changedCells(furnished, { ...furnished, props: [...furnished.props] })).toEqual([]);
  });

  test('a horizontal edge: the cells above and below it, or the one cell at the border', () => {
    expect(changedCells(map, paintEdge(map, H(3, 2), { kind: 'wall' }))).toEqual([
      { x: 3, y: 2 },
      { x: 3, y: 1 },
    ]);
    expect(changedCells(map, paintEdge(map, H(3, 0), { kind: 'wall' }))).toEqual([
      { x: 3, y: 0 },
      { x: 3, y: 0 },
    ]);
    expect(changedCells(map, paintEdge(map, H(3, 8), { kind: 'wall' }))).toEqual([
      { x: 3, y: 7 },
      { x: 3, y: 7 },
    ]);
  });

  test('a vertical edge: the cells left and right of it, or the one cell at the border', () => {
    expect(changedCells(map, paintEdge(map, V(4, 5), { kind: 'wall' }))).toEqual([
      { x: 4, y: 5 },
      { x: 3, y: 5 },
    ]);
    expect(changedCells(map, paintEdge(map, V(0, 5), { kind: 'wall' }))).toEqual([
      { x: 0, y: 5 },
      { x: 0, y: 5 },
    ]);
    expect(changedCells(map, paintEdge(map, V(10, 5), { kind: 'wall' }))).toEqual([
      { x: 9, y: 5 },
      { x: 9, y: 5 },
    ]);
  });

  const zoned = createZone(map, {
    id: 'a',
    kind: 'trap',
    name: 'A',
    cells: [12, 13],
  });
  const twoZones = createZone(zoned, {
    id: 'b',
    kind: 'area',
    name: 'B',
    cells: [55],
  });

  test('zones: the cells of the zones added, removed or changed, not of the others', () => {
    expect(changedCells(map, zoned)).toEqual([
      { x: 2, y: 1 },
      { x: 3, y: 1 },
    ]);
    expect(changedCells(zoned, twoZones)).toEqual([{ x: 5, y: 5 }]);
    expect(changedCells(twoZones, zoned)).toEqual([{ x: 5, y: 5 }]);
    const renamed = updateZone(twoZones, 'a', { name: 'Otra' });
    expect(changedCells(twoZones, renamed)).toEqual([
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
    ]);
  });

  const orc = (x: number, y: number) => ({
    id: 't',
    x,
    y,
    category: 'medium' as const,
    label: 'Orco',
    kind: 'monster' as const,
    side: 'foe' as const,
    hidden: false,
    monsterId: null,
  });
  const lamp = (x: number, y: number) => ({
    id: 'l',
    x,
    y,
    brightFeet: 5,
    dimFeet: 5,
    color: '#ffcc66',
    flicker: 'none' as const,
  });
  const ZONE_A = [
    { x: 2, y: 1 },
    { x: 3, y: 1 },
  ];

  test('a token or a light away from every zone repaints no zone', () => {
    expect(changedCells(twoZones, placeToken(twoZones, orc(0, 0)))).toEqual([]);
    expect(changedCells(twoZones, placeLight(twoZones, lamp(0, 0)))).toEqual([]);
  });

  test('a token or a light on a zone can move its label: only that zone is redrawn', () => {
    const onA = placeToken(twoZones, orc(2, 1));
    expect(changedCells(twoZones, onA)).toEqual(ZONE_A);
    expect(changedCells(onA, twoZones)).toEqual(ZONE_A);
    expect(changedCells(twoZones, placeLight(twoZones, lamp(5, 5)))).toEqual([{ x: 5, y: 5 }]);
  });

  test('a token that moves between two zones redraws both, and nothing else', () => {
    const from = placeToken(twoZones, orc(2, 1));
    const to = placeToken(twoZones, orc(5, 5));
    expect(changedCells(from, to)).toEqual([...ZONE_A, { x: 5, y: 5 }]);
  });

  test('a token of one size covers every cell of its footprint', () => {
    const big = placeToken(twoZones, { ...orc(4, 4), category: 'large' as const });
    expect(changedCells(twoZones, big)).toEqual([{ x: 5, y: 5 }]);
  });

  test.each([
    [24, true],
    [25, true],
    [34, true],
    [35, true],
    [23, false],
    [33, false],
    [14, false],
    [15, false],
    [26, false],
    [36, false],
    [44, false],
    [45, false],
    [42, false],
    [52, false],
    [43, false],
    [53, false],
  ])(
    'a large token at (4, 2) covers exactly a 2 by 2 footprint: the cell %i is redrawn: %s',
    (index, redrawn) => {
      const zone = createZone(map, { id: 'z', kind: 'area', name: 'Z', cells: [index] });
      const cell = { x: index % 10, y: Math.floor(index / 10) };
      const placed = placeToken(zone, { ...orc(4, 2), category: 'large' as const });
      expect(changedCells(zone, placed)).toEqual(redrawn ? [cell] : []);
    },
  );

  test('a token or a light that stayed as it was repaints nothing, whatever else came', () => {
    const settled = placeLight(placeToken(twoZones, orc(2, 1)), lamp(3, 1));
    const another = placeLight(placeToken(settled, { ...orc(0, 0), id: 'u' }), {
      ...lamp(0, 1),
      id: 'm',
    });
    expect(changedCells(settled, another)).toEqual([]);
    expect(changedCells(another, settled)).toEqual([]);
  });

  test('a zone that shares cells with one touched is redrawn too, as its label takes what the other left', () => {
    const crossing = createZone(twoZones, { id: 'c', kind: 'area', name: 'C', cells: [13, 14] });
    const cells = changedCells(crossing, placeToken(crossing, orc(2, 1)));
    expect(cells).toEqual([...ZONE_A, { x: 3, y: 1 }, { x: 4, y: 1 }]);
    expect(changedCells(map, { ...map, tokens: [] })).toEqual([]);
  });

  test('a zone reaches others through a chain of shared cells, whatever the order of the zones', () => {
    const chained = createZone(
      createZone(zoned, { id: 'd', kind: 'area', name: 'D', cells: [14, 15] }),
      { id: 'c', kind: 'area', name: 'C', cells: [13, 14] },
    );
    const cells = changedCells(chained, placeToken(chained, orc(2, 1)));
    expect(cells).toEqual([
      ...ZONE_A,
      { x: 3, y: 1 },
      { x: 4, y: 1 },
      { x: 4, y: 1 },
      { x: 5, y: 1 },
    ]);
  });

  test('a light left without its carrier, which stays where it was dropped, repaints the zone it lands on', () => {
    const carried = {
      ...twoZones,
      tokens: [{ ...placeToken(twoZones, orc(8, 6)).tokens[0] } as MapToken],
      lights: [{ ...lamp(2, 1), tokenId: 't' }],
    };
    const orphan = { ...carried, tokens: [] };
    expect(changedCells(carried, orphan)).toEqual(ZONE_A);
    expect(changedCells(orphan, carried)).toEqual(ZONE_A);
  });
});

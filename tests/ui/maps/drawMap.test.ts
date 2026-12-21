import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  createZone,
  paintEdge,
  paintTerrain,
} from '../../../src/application/board/editor/EditorCommand';
import { fogShadeOf } from '../../../src/application/board/table/fogShade';
import type { Diagonal, Edge, GridMap, Material } from '../../../src/domain/board/GridMap';
import {
  backingRatio,
  doorBadge,
  drawMemoryTrace,
  drawStill,
  type Frame,
  MAX_BACKING_PIXELS,
  TEXTURE_CELL_PX,
  wallWidth,
} from '../../../src/ui/maps/drawMap';
import { type Call, PALETTE, recordingContext, TEXTURES } from './fakeContext';

function draw(map: GridMap, over: Partial<Frame> = {}, edgeFocus = false) {
  const ctx = recordingContext();
  const frame: Frame = {
    cellPx: 40,
    pixelRatio: 2,
    x: 0,
    y: 0,
    width: map.width * 40,
    height: map.height * 40,
    range: { column0: 0, column1: map.width, row0: 0, row1: map.height },
    ...over,
  };
  drawStill(ctx, map, frame, PALETTE, TEXTURES, { edgeFocus });
  return ctx.calls;
}

const strokes = (calls: Call[]) => calls.filter((call) => call.name === 'stroke');
const lines = (calls: Call[]) =>
  calls.filter((c) => c.name === 'moveTo' || c.name === 'lineTo').map((c) => c.args);
/** The calls after the grid stroke: the edges. */
const afterGrid = (calls: Call[]) =>
  calls.slice(calls.findIndex((c) => c.name === 'stroke' && c.strokeStyle === 'grid') + 1);
const edgeCalls = (edge: Edge, axis: 'horizontal' | 'vertical' = 'horizontal', index = 7) =>
  afterGrid(draw(paintEdge(blankMap(5, 5), { axis, index }, edge)));

describe('drawStill', () => {
  test('scales for the pixel ratio, clears, moves to the corner of the map and restores', () => {
    const calls = draw(blankMap(6, 4), { x: 15, y: 25, width: 300, height: 200 });
    expect(calls[0]?.name).toBe('save');
    expect(calls[1]).toMatchObject({ name: 'scale', args: [2, 2] });
    expect(calls[2]).toMatchObject({ name: 'clearRect', args: [0, 0, 300, 200] });
    expect(calls[3]).toMatchObject({ name: 'translate', args: [15, 25] });
    expect(calls.at(-1)?.name).toBe('restore');
  });

  test('the ground is the texture over the cells in range, scaled with the zoom', () => {
    const calls = draw(blankMap(6, 4), {
      cellPx: 64,
      range: { column0: 1, column1: 5, row0: 2, row1: 4 },
    });
    expect(TEXTURE_CELL_PX).toBe(32);
    expect(calls[5]).toMatchObject({ name: 'scale', args: [2, 2] });
    const rect = calls.find((c) => c.name === 'rect');
    expect(rect?.args).toEqual([32, 64, 128, 64]);
    const fill = calls.find((c) => c.name === 'fill');
    expect(fill?.fillStyle).toBe('tex-ground');
  });

  test('draws the grid in one path, one line per column and row border', () => {
    const calls = draw(blankMap(6, 4));
    const grid = strokes(calls).filter((c) => c.strokeStyle === 'grid');
    expect(grid).toHaveLength(1);
    expect(grid[0]?.lineWidth).toBe(1);
    const gridLines = lines(calls);
    expect(gridLines).toHaveLength(2 * (7 + 5));
    expect(gridLines.slice(0, 2)).toEqual([
      [0, 0],
      [0, 160],
    ]);
    expect(gridLines.at(-1)).toEqual([240, 160]);
  });

  test('a blank map has no terrain, zone or wall strokes', () => {
    const calls = draw(blankMap(4, 4));
    expect(strokes(calls).map((c) => c.strokeStyle)).toEqual(['grid']);
    expect(lines(afterGrid(calls))).toEqual([]);
  });
});

describe('walls', () => {
  test('are as thick as 11 % of the cell, never below 3 px', () => {
    expect(wallWidth(40)).toBeCloseTo(4.4);
    expect(wallWidth(20)).toBe(3);
    expect(wallWidth(100)).toBeCloseTo(11);
  });

  test('a wall is one cased line along its edge, joined round', () => {
    const calls = edgeCalls({ kind: 'wall' });
    expect(lines(calls)).toEqual([
      [80, 40],
      [120, 40],
    ]);
    const [casing, core] = strokes(calls);
    expect(casing).toMatchObject({ strokeStyle: 'wallCase', lineWidth: 4.4 + 3, dash: [] });
    expect(core).toMatchObject({ strokeStyle: 'wall', lineWidth: 4.4 });
    expect(strokes(calls)).toHaveLength(2);
  });

  test('every wall goes in the one path', () => {
    let map = blankMap(5, 5);
    map = paintEdge(map, { axis: 'horizontal', index: 7 }, { kind: 'wall' });
    map = paintEdge(map, { axis: 'vertical', index: 8 }, { kind: 'wall' });
    const calls = afterGrid(draw(map));
    expect(strokes(calls)).toHaveLength(2);
    expect(lines(calls)).toEqual([
      [80, 40],
      [120, 40],
      [80, 40],
      [80, 80],
    ]);
  });

  test('a window is two cased stubs and a thin cased pane in the gap', () => {
    const calls = edgeCalls({ kind: 'window' });
    const drawn = strokes(calls);
    expect(drawn.map((c) => [c.strokeStyle, c.lineWidth])).toEqual([
      ['wallCase', 7.4],
      ['wall', 4.4],
      ['wallCase', 5],
      ['glass', 2],
    ]);
    expect(lines(calls).slice(4)).toEqual([
      [88, 40],
      [112, 40],
    ]);
  });

  test('a door is two stubs and a round badge of chip colour in the gap, ringed in wood over a case', () => {
    const calls = edgeCalls({ kind: 'door', state: 'closed' });
    expect(lines(calls).slice(0, 4)).toEqual([
      [80, 40],
      [88, 40],
      [112, 40],
      [120, 40],
    ]);
    const badge = calls.find((c) => c.name === 'arc');
    expect(badge?.args).toEqual([100, 40, 8, 0, Math.PI * 2]);
    const after = calls.slice(calls.indexOf(badge as Call));
    expect(after.find((c) => c.name === 'fill')?.fillStyle).toBe('chip');
    expect(strokes(after).slice(0, 2)).toMatchObject([
      { strokeStyle: 'wallCase', lineWidth: 4 },
      { strokeStyle: 'door', lineWidth: 2, dash: [] },
    ]);
  });

  test('the badge is a fifth of a cell, between 7 and 13 px', () => {
    expect(doorBadge(20)).toBe(7);
    expect(doorBadge(50)).toBe(10);
    expect(doorBadge(100)).toBe(13);
  });

  test('a closed door is an ink outline with a knob', () => {
    const calls = edgeCalls({ kind: 'door', state: 'closed' });
    expect(calls.find((c) => c.name === 'rect')?.args).toEqual([96, 34.72, 8, 10.56]);
    expect(strokes(calls).at(-1)).toMatchObject({ strokeStyle: 'ink', lineWidth: 1.5 });
    const knob = calls.filter((c) => c.name === 'arc').at(-1);
    expect(knob?.args.slice(0, 3)).toEqual([101.8, 40.528, 1]);
    expect(calls.filter((c) => c.name === 'fill').at(-1)?.fillStyle).toBe('ink');
  });

  test('a locked door is a filled ink door with a keyhole of chip colour', () => {
    const calls = edgeCalls({ kind: 'door', state: 'locked' });
    const fills = calls.filter((c) => c.name === 'fill');
    expect(fills.slice(-2).map((c) => c.fillStyle)).toEqual(['ink', 'chip']);
    expect(calls.filter((c) => c.name === 'rect')).toHaveLength(2);
  });

  test('an open door is its frame with the leaf swung ajar and filled', () => {
    const calls = edgeCalls({ kind: 'door', state: 'open' });
    expect(calls.find((c) => c.name === 'rect')?.args).toEqual([96, 34.72, 8, 10.56]);
    expect(calls.find((c) => c.name === 'closePath')).toBeDefined();
    expect(calls.filter((c) => c.name === 'fill').at(-1)?.fillStyle).toBe('ink');
  });

  test('a door on a vertical edge has its badge at the middle of the edge', () => {
    const calls = edgeCalls({ kind: 'door', state: 'closed' }, 'vertical', 8);
    expect(calls.find((c) => c.name === 'arc')?.args.slice(0, 2)).toEqual([80, 60]);
  });

  test('a secret door has dashed stubs and a dashed ring, and the dash is cleared after', () => {
    const secret = edgeCalls({ kind: 'secretDoor', state: 'closed' });
    const plain = edgeCalls({ kind: 'door', state: 'closed' });
    expect(strokes(secret)[0]?.dash).toEqual([6, 4]);
    expect(strokes(secret)[1]?.dash).toEqual([6, 4]);
    expect(strokes(secret)[3]).toMatchObject({ strokeStyle: 'previewSecret', dash: [3, 2.5] });
    expect(strokes(secret).at(-1)?.dash).toEqual([]);
    expect(strokes(plain)[0]?.dash).toEqual([]);
  });

  test('edges of every kind differ from one another', () => {
    const shape = (edge: Edge) =>
      JSON.stringify(
        edgeCalls(edge).map(({ name, args, lineWidth, dash, fillStyle, strokeStyle }) => [
          name,
          args,
          lineWidth,
          dash,
          fillStyle,
          strokeStyle,
        ]),
      );
    const kinds: Edge[] = [
      { kind: 'wall' },
      { kind: 'window' },
      { kind: 'door', state: 'closed' },
      { kind: 'door', state: 'open' },
      { kind: 'door', state: 'locked' },
      { kind: 'secretDoor', state: 'closed' },
    ];
    expect(new Set(kinds.map(shape)).size).toBe(kinds.length);
  });
});

describe('diagonal walls', () => {
  const crossed = (marks: [number, Diagonal][]) => ({
    ...blankMap(5, 5),
    diagonals: blankMap(5, 5).diagonals.map((d, i) => marks.find(([at]) => at === i)?.[1] ?? d),
  });

  test('a backslash is one cased line from the top left to the bottom right of its cell', () => {
    const calls = afterGrid(draw(crossed([[7, 'backslash']])));
    expect(lines(calls)).toEqual([
      [80, 40],
      [120, 80],
    ]);
    const [casing, core] = strokes(calls);
    expect(casing).toMatchObject({ strokeStyle: 'wallCase', lineWidth: 4.4 + 3 });
    expect(core).toMatchObject({ strokeStyle: 'wall', lineWidth: 4.4 });
    expect(strokes(calls)).toHaveLength(2);
  });

  test('a slash runs from the bottom left to the top right', () => {
    expect(lines(afterGrid(draw(crossed([[7, 'slash']]))))).toEqual([
      [80, 80],
      [120, 40],
    ]);
  });

  test('goes in the one path of the walls, after the edges', () => {
    const map = paintEdge(
      crossed([[7, 'slash']]),
      { axis: 'horizontal', index: 7 },
      { kind: 'wall' },
    );
    const calls = afterGrid(draw(map));
    expect(strokes(calls)).toHaveLength(2);
    expect(lines(calls)).toEqual([
      [80, 40],
      [120, 40],
      [80, 80],
      [120, 40],
    ]);
  });

  test('only those in range are drawn, the last row and column of the range left out', () => {
    const map = crossed([
      [0, 'backslash'],
      [6, 'slash'],
      [12, 'backslash'],
      [18, 'slash'],
    ]);
    const calls = afterGrid(draw(map, { range: { column0: 1, column1: 3, row0: 1, row1: 3 } }));
    expect(lines(calls)).toEqual([
      [40, 80],
      [80, 40],
      [80, 80],
      [120, 120],
    ]);
  });

  test('a map without them has no extra stroke', () => {
    expect(strokes(afterGrid(draw(blankMap(5, 5))))).toHaveLength(0);
  });

  test('bring no node of their own when a wall tool is in hand', () => {
    const calls = afterGrid(draw(crossed([[7, 'backslash']]), {}, true));
    expect(calls.some((call) => call.name === 'arc')).toBe(false);
    expect(strokes(calls)).toHaveLength(3);
  });
});

describe('the layer in hand', () => {
  const NODE = 40 * 0.07;
  const room = () => {
    let map = blankMap(5, 5);
    for (const index of [6, 7]) {
      map = paintEdge(map, { axis: 'horizontal', index }, { kind: 'wall' });
    }
    return paintEdge(map, { axis: 'vertical', index: 8 }, { kind: 'wall' });
  };
  const nodes = (calls: Call[]) => {
    const fill = calls.find((c) => c.name === 'fill' && c.fillStyle === 'gold');
    if (!fill) return [];
    let start = calls.indexOf(fill);
    while (calls[start]?.name !== 'beginPath') start--;
    return calls
      .slice(start, calls.indexOf(fill))
      .filter((c) => c.name === 'arc')
      .map((c) => c.args.slice(0, 3));
  };

  test('without a wall tool, the walls step back a little and have no nodes', () => {
    const calls = afterGrid(draw(room()));
    expect(strokes(calls).every((c) => c.alpha === 0.72)).toBe(true);
    expect(nodes(calls)).toEqual([]);
  });

  test('with a wall tool, the walls are at full strength with a gold node at each end, turn and branch', () => {
    const calls = afterGrid(draw(room(), {}, true));
    expect(
      strokes(calls)
        .slice(0, 2)
        .every((c) => c.alpha === 1),
    ).toBe(true);
    expect(nodes(calls)).toEqual([
      [40, 40, NODE],
      [80, 40, NODE],
      [120, 40, NODE],
      [80, 80, NODE],
    ]);
    expect(strokes(calls).at(-1)).toMatchObject({ strokeStyle: 'wallCase', lineWidth: 1.5 });
  });

  test('a straight run has no node where it passes, across or down', () => {
    let down = blankMap(5, 5);
    for (const index of [7, 13]) {
      down = paintEdge(down, { axis: 'vertical', index }, { kind: 'window' });
    }
    expect(nodes(afterGrid(draw(down, {}, true)))).toEqual([
      [40, 40, NODE],
      [40, 120, NODE],
    ]);
  });

  test('a node is at least 2.5 px', () => {
    expect(nodes(afterGrid(draw(room(), { cellPx: 20 }, true)))[0]?.[2]).toBe(2.5);
  });
});

describe('terrain', () => {
  const marked = (terrain: 'water' | 'difficult' | 'impassable') =>
    draw(paintTerrain(blankMap(5, 5), { x: 1, y: 2 }, terrain, 1));
  /** The calls between the ground fill and the grid. */
  const terrainCalls = (calls: Call[]) => {
    const start = calls.findIndex((c) => c.name === 'fill') + 1;
    const grid = calls.findIndex((c) => c.name === 'stroke' && c.strokeStyle === 'grid');
    const end = calls
      .slice(0, grid)
      .map((c) => c.name)
      .lastIndexOf('beginPath');
    return calls.slice(start, end);
  };

  test('is filled with its texture, scaled with the zoom like the ground', () => {
    for (const terrain of ['water', 'difficult', 'impassable'] as const) {
      const calls = terrainCalls(marked(terrain));
      const fill = calls.find((c) => c.name === 'fill' && c.fillStyle === `tex-${terrain}`);
      expect(fill).toBeTruthy();
      const scaled = calls.find((c) => c.name === 'scale');
      expect(scaled?.args).toEqual([40 / 32, 40 / 32]);
      const rect = calls.find((c, at) => c.name === 'rect' && calls[at - 1]?.name === 'beginPath');
      expect(rect?.args).toEqual([32, 64, 32, 32]);
    }
  });

  test('water is marked with two waves', () => {
    const calls = terrainCalls(marked('water'));
    const marks = calls.filter((c) => c.name === 'moveTo' || c.name === 'quadraticCurveTo');
    expect(marks.map((c) => c.args)).toEqual([
      [46, 92.8],
      [53, 88.8, 60, 92.8],
      [67, 96.8, 74, 92.8],
      [46, 105.6],
      [53, 101.6, 60, 105.6],
      [67, 109.6, 74, 105.6],
    ]);
    expect(strokes(calls)[0]).toMatchObject({ strokeStyle: 'waterDetail', lineWidth: 1.5 });
  });

  test('difficult ground is hatched', () => {
    const calls = terrainCalls(marked('difficult'));
    expect(lines(calls)).toEqual([
      [50, 120],
      [80, 90],
      [60, 120],
      [80, 100],
      [70, 120],
      [80, 110],
    ]);
    expect(strokes(calls)[0]?.strokeStyle).toBe('difficultDetail');
  });

  test('impassable rock is crossed out', () => {
    const calls = terrainCalls(marked('impassable'));
    expect(lines(calls)).toEqual([
      [44, 84],
      [76, 116],
      [76, 84],
      [44, 116],
    ]);
    expect(strokes(calls)[0]?.strokeStyle).toBe('impassableDetail');
  });

  test('a terrain that is not on the map draws no mark', () => {
    const calls = terrainCalls(marked('water'));
    expect(strokes(calls)).toHaveLength(1);
    expect(calls.filter((c) => c.name === 'fill')).toHaveLength(3);
  });
});

describe('a material on the floor', () => {
  const deep = () => {
    const map = paintTerrain(blankMap(5, 5), { x: 1, y: 2 }, 'water', 1);
    return draw({ ...map, floor: map.floor.map((m, i) => (i === 11 ? 'deep' : m)) });
  };

  test('takes the place of the texture of the terrain on its cell', () => {
    const calls = deep();
    const fills = calls.filter((c) => c.name === 'fill').map((c) => c.fillStyle);
    expect(fills).toContain('floor-deep');
    const water = calls.findIndex((c) => c.name === 'fill' && c.fillStyle === 'tex-water');
    expect(calls.slice(0, water).filter((c) => c.name === 'rect')).toHaveLength(1);
    expect(calls.slice(water - 4, water).some((c) => c.name === 'rect')).toBe(false);
  });

  test('is drawn after the textures of the terrain and before the marks of the terrain', () => {
    const calls = deep();
    const at = (match: (c: Call) => boolean) => calls.findIndex(match);
    const rock = at((c) => c.name === 'fill' && c.fillStyle === 'tex-impassable');
    const floor = at((c) => c.name === 'fill' && c.fillStyle === 'floor-deep');
    const mark = at((c) => c.name === 'stroke' && c.strokeStyle === 'waterDetail');
    expect(rock).toBeGreaterThan(-1);
    expect(floor).toBeGreaterThan(rock);
    expect(mark).toBeGreaterThan(floor);
  });

  test('keeps the mark of its terrain, so the rule reads without colour', () => {
    expect(
      deep().filter((c) => c.name === 'stroke' && c.strokeStyle === 'waterDetail'),
    ).toHaveLength(1);
  });
});

describe('the hatching of difficult terrain over a material', () => {
  const marks = (material: Material | null) => {
    const map = paintTerrain(blankMap(5, 5), { x: 1, y: 2 }, 'difficult', 3);
    const painted = { ...map, floor: map.floor.map((m, i) => (i === 11 ? material : m)) };
    const calls = draw(painted).filter(
      (c) => c.name === 'stroke' && c.strokeStyle === 'difficultDetail',
    );
    return calls.map((c) => c.alpha);
  };

  test('is as strong as ever on bare ground and on materials that do not look slow', () => {
    expect(marks(null)).toStrictEqual([1]);
    expect(marks('mud')).toStrictEqual([1]);
    expect(marks('grass')).toStrictEqual([1]);
  });

  test('is a hint over ice, snow and shallow water, and the rest of the cells keep it whole', () => {
    for (const material of ['ice', 'snow', 'shallow'] as const) {
      expect(marks(material), material).toStrictEqual([1, 0.3]);
    }
  });

  test('is left alone over the cells with another terrain', () => {
    const map = paintTerrain(blankMap(5, 5), { x: 1, y: 2 }, 'water', 1);
    const calls = draw({ ...map, floor: map.floor.map((m, i) => (i === 11 ? 'ice' : m)) });
    const water = calls.filter((c) => c.name === 'stroke' && c.strokeStyle === 'waterDetail');
    expect(water.map((c) => c.alpha)).toStrictEqual([1]);
  });
});

describe('the range', () => {
  test('only what is in range is drawn', () => {
    let map = blankMap(20, 20);
    map = paintTerrain(map, { x: 0, y: 0 }, 'water', 1);
    map = paintTerrain(map, { x: 12, y: 12 }, 'water', 1);
    map = paintTerrain(map, { x: 19, y: 19 }, 'water', 1);
    map = paintEdge(map, { axis: 'horizontal', index: 0 }, { kind: 'wall' });
    map = paintEdge(map, { axis: 'vertical', index: 12 * 21 + 12 }, { kind: 'wall' });
    const range = { column0: 9, column1: 15, row0: 9, row1: 15 };
    const calls = draw(map, { range });
    const cells = calls.filter((c) => c.name === 'rect').map((c) => c.args);
    expect(cells).toEqual([
      [9 * 32, 9 * 32, 6 * 32, 6 * 32],
      [12 * 32, 12 * 32, 32, 32],
    ]);
    expect(lines(afterGrid(calls))).toEqual([
      [480, 480],
      [480, 520],
    ]);
    const grid = lines(
      calls.slice(
        0,
        calls.findIndex((c) => c.strokeStyle === 'grid' && c.name === 'stroke'),
      ),
    ).slice(-2 * 14);
    expect(grid[0]).toEqual([360, 360]);
    expect(grid.at(-1)).toEqual([600, 600]);
  });

  test('the edges on the last row and column of the range are drawn too', () => {
    let map = blankMap(10, 10);
    map = paintEdge(map, { axis: 'horizontal', index: 5 * 10 + 4 }, { kind: 'wall' });
    map = paintEdge(map, { axis: 'vertical', index: 4 * 11 + 5 }, { kind: 'wall' });
    map = paintEdge(map, { axis: 'horizontal', index: 6 * 10 + 4 }, { kind: 'wall' });
    map = paintEdge(map, { axis: 'vertical', index: 4 * 11 + 6 }, { kind: 'wall' });
    const calls = afterGrid(draw(map, { range: { column0: 4, column1: 5, row0: 4, row1: 5 } }));
    expect(lines(calls)).toEqual([
      [160, 200],
      [200, 200],
      [200, 160],
      [200, 200],
    ]);
  });

  test('zones are drawn between the terrain and the grid', () => {
    const map = createZone(blankMap(5, 5), { id: 'z', kind: 'area', name: 'Sala', cells: [6] });
    const calls = draw(map);
    const zone = calls.findIndex((c) => c.name === 'fill' && c.fillStyle === 'zoneArea');
    const grid = calls.findIndex((c) => c.name === 'stroke' && c.strokeStyle === 'grid');
    expect(zone).toBeGreaterThan(0);
    expect(zone).toBeLessThan(grid);
  });
});

describe('a part', () => {
  test('clears and redraws only its cells, clipped to them, over the cache of the whole map', () => {
    let map = blankMap(20, 10);
    map = paintTerrain(map, { x: 2, y: 2 }, 'water', 1);
    map = paintTerrain(map, { x: 8, y: 2 }, 'water', 1);
    const ctx = recordingContext();
    const frame: Frame = {
      cellPx: 40,
      pixelRatio: 1,
      x: 0,
      y: 0,
      width: 800,
      height: 400,
      range: { column0: 0, column1: 20, row0: 0, row1: 10 },
    };
    drawStill(ctx, map, frame, PALETTE, TEXTURES, {
      part: { column0: 7, column1: 10, row0: 1, row1: 4 },
    });
    expect(ctx.calls.slice(0, 7).map((c) => [c.name, c.args])).toEqual([
      ['save', []],
      ['scale', [1, 1]],
      ['translate', [0, 0]],
      ['beginPath', []],
      ['rect', [280, 40, 120, 120]],
      ['clip', []],
      ['clearRect', [280, 40, 120, 120]],
    ]);
    const cells = ctx.calls.filter((c) => c.name === 'rect').map((c) => c.args);
    expect(cells).toContainEqual([8 * 32, 2 * 32, 32, 32]);
    expect(cells).not.toContainEqual([2 * 32, 2 * 32, 32, 32]);
  });

  test('takes in the zones up to four cells to its left, whose labels can reach into it', () => {
    const map = createZone(blankMap(20, 10), { id: 'z', kind: 'area', name: 'Sala', cells: [23] });
    const zoneDrawn = (column0: number) => {
      const ctx = recordingContext();
      const frame: Frame = {
        cellPx: 40,
        pixelRatio: 1,
        x: 0,
        y: 0,
        width: 800,
        height: 400,
        range: { column0: 0, column1: 20, row0: 0, row1: 10 },
      };
      drawStill(ctx, map, frame, PALETTE, TEXTURES, {
        part: { column0, column1: 12, row0: 0, row1: 4 },
      });
      return ctx.calls.some((c) => c.name === 'rect' && c.args.join() === '120,40,40,40');
    };
    expect(zoneDrawn(7)).toBe(true);
    expect(zoneDrawn(8)).toBe(false);
    expect(zoneDrawn(1)).toBe(true);
  });
});

describe('backingRatio', () => {
  test('is the screen ratio while the canvas is small', () => {
    expect(backingRatio(2, 1000, 700)).toBe(2);
    expect(backingRatio(3, 1280, 800)).toBe(3);
  });

  test('is cut so that the backing store stays under 16 million pixels', () => {
    expect(MAX_BACKING_PIXELS).toBe(16_000_000);
    const ratio = backingRatio(2, 4340, 4340);
    expect(ratio).toBeLessThan(1);
    expect(4340 * ratio * 4340 * ratio).toBeCloseTo(16_000_000, 0);
    expect(backingRatio(4, 2000, 2000)).toBe(2);
  });
});

describe('drawStill with a picture under the grid', () => {
  const picture = {
    source: { name: 'picture' } as unknown as CanvasImageSource,
    width: 1000,
    height: 800,
  };
  const gridded = (map: GridMap): GridMap => ({
    ...map,
    grid: { cellPx: 100, offsetX: 30, offsetY: 20 },
  });

  function drawWith(map: GridMap, over: Partial<Frame> = {}) {
    const ctx = recordingContext();
    const frame: Frame = {
      cellPx: 50,
      pixelRatio: 1,
      x: 0,
      y: 0,
      width: map.width * 50,
      height: map.height * 50,
      range: { column0: 0, column1: map.width, row0: 0, row1: map.height },
      ...over,
    };
    drawStill(ctx, map, frame, PALETTE, TEXTURES, { background: picture });
    return ctx;
  }

  test('draws the picture scaled so that a cell of its grid is a cell of the map, from its first line', () => {
    const { calls } = drawWith(gridded(blankMap(6, 4)));
    const images = calls.filter((c) => c.name === 'drawImage');
    expect(images).toHaveLength(1);
    expect(images[0]?.args).toEqual([picture.source, -15, -10, 500, 400]);
  });

  test('clips the picture to the cells in range and draws it between the ground and the terrain', () => {
    const { calls } = drawWith(gridded(paintTerrain(blankMap(6, 4), { x: 1, y: 1 }, 'water', 1)), {
      range: { column0: 1, column1: 5, row0: 2, row1: 4 },
    });
    const clip = calls.findIndex((c) => c.name === 'clip');
    const rect = calls.findIndex((c) => c.name === 'rect' && c.args.join() === '50,100,200,100');
    const image = calls.findIndex((c) => c.name === 'drawImage');
    expect(rect).toBeGreaterThan(-1);
    expect(clip).toBe(rect + 1);
    expect(image).toBe(clip + 1);
    expect(calls[image - 4]?.name).toBe('save');
    expect(calls[image + 1]?.name).toBe('restore');
    const ground = calls.findIndex((c) => c.name === 'fill' && c.fillStyle === 'tex-ground');
    expect(ground).toBeLessThan(image);
  });

  test('asks for the best resampling only while the picture is drawn', () => {
    const ctx = drawWith(gridded(blankMap(6, 4)));
    expect(ctx.calls.find((c) => c.name === 'drawImage')?.smoothing).toBe('high');
    expect(ctx.imageSmoothingQuality).toBe('low');
  });

  test('lets a picture show through the texture of a terrain but keeps its marks at full strength', () => {
    const { calls } = drawWith(gridded(paintTerrain(blankMap(6, 4), { x: 1, y: 1 }, 'water', 1)));
    const water = calls.find((c) => c.name === 'fill' && c.fillStyle === 'tex-water');
    expect(water?.alpha).toBe(0.55);
    const mark = calls.find((c) => c.name === 'stroke' && c.strokeStyle === 'waterDetail');
    expect(mark?.alpha).toBe(1);
  });

  test('draws the grid with a light case under it', () => {
    const { calls } = drawWith(gridded(blankMap(6, 4)));
    const cased = calls.find((c) => c.name === 'stroke' && c.strokeStyle === 'paper');
    expect(cased).toMatchObject({ lineWidth: 3, alpha: 0.4 });
    const line = calls.find((c) => c.name === 'stroke' && c.strokeStyle === 'grid');
    expect(line).toMatchObject({ lineWidth: 1, alpha: 1 });
    expect(calls.indexOf(cased as Call)).toBeLessThan(calls.indexOf(line as Call));
  });

  test('draws no grid, nor its case, when the map hides it, and still the walls', () => {
    const walled = paintEdge(
      gridded(blankMap(6, 4)),
      { axis: 'horizontal', index: 8 },
      { kind: 'wall' },
    );
    const { calls } = drawWith({ ...walled, gridShown: false });
    expect(calls.some((c) => c.name === 'stroke' && c.strokeStyle === 'grid')).toBe(false);
    expect(calls.some((c) => c.name === 'stroke' && c.strokeStyle === 'paper')).toBe(false);
    expect(calls.some((c) => c.name === 'stroke' && c.strokeStyle === 'wall')).toBe(true);
  });

  test('draws the grid of a map that hides it when the picture has not come', () => {
    const ctx = recordingContext();
    const map = { ...blankMap(6, 4), gridShown: false };
    const frame: Frame = {
      cellPx: 50,
      pixelRatio: 1,
      x: 0,
      y: 0,
      width: 300,
      height: 200,
      range: { column0: 0, column1: 6, row0: 0, row1: 4 },
    };
    drawStill(ctx, map, frame, PALETTE, TEXTURES, { background: null });
    expect(strokes(ctx.calls).map((c) => c.strokeStyle)).toContain('grid');
  });

  test('draws nothing of the kind without a picture, and the terrain at full strength', () => {
    const map = paintTerrain(blankMap(6, 4), { x: 1, y: 1 }, 'water', 1);
    const calls = draw(map);
    expect(calls.some((c) => c.name === 'drawImage')).toBe(false);
    expect(calls.some((c) => c.name === 'stroke' && c.strokeStyle === 'paper')).toBe(false);
    expect(calls.find((c) => c.name === 'fill' && c.fillStyle === 'tex-water')?.alpha).toBe(1);
  });
});

describe('drawMemoryTrace', () => {
  const frame: Frame = {
    cellPx: 40,
    pixelRatio: 1,
    x: 0,
    y: 0,
    width: 120,
    height: 80,
    range: { column0: 0, column1: 3, row0: 0, row1: 2 },
  };
  const shade = fogShadeOf(
    ['explored', 'unexplored', 'visible', 'visible', 'explored', 'unexplored'],
    3,
    2,
  );
  const trace = (withGrid = true, withWalls = true) => {
    const ctx = recordingContext();
    const walled = paintEdge(blankMap(3, 2), { axis: 'horizontal', index: 4 }, { kind: 'wall' });
    drawMemoryTrace(ctx, walled, frame, PALETTE, shade, withGrid, withWalls);
    return ctx.calls;
  };

  test('is clipped to the remembered cells alone', () => {
    const calls = trace();
    const clip = calls.findIndex((c) => c.name === 'clip');
    expect(calls.filter((c) => c.name === 'rect').map((c) => c.args)).toStrictEqual([
      [0, 0, 40, 40],
      [40, 40, 40, 40],
    ]);
    expect(calls.findIndex((c) => c.name === 'stroke')).toBeGreaterThan(clip);
    expect(calls.at(-1)?.name).toBe('restore');
  });

  test('draws the grid and the walls in the colour of the memory', () => {
    const colours = strokes(trace()).map((c) => c.strokeStyle);
    expect(colours).toContain('fogMemory');
    expect(colours).not.toContain('grid');
    expect(colours).not.toContain('wall');
  });

  test('keeps the walls but not the grid when it is left out', () => {
    const calls = trace(false);
    expect(strokes(calls)).toHaveLength(strokes(trace(true)).length - 1);
    expect(strokes(calls).map((c) => c.strokeStyle)).toContain('fogMemory');
    expect(calls.filter((c) => c.name === 'moveTo').length).toBeLessThan(
      trace(true).filter((c) => c.name === 'moveTo').length,
    );
  });

  test('keeps the doors but not the walls when they are left out', () => {
    const ctx = recordingContext();
    const map = paintEdge(
      paintEdge(blankMap(3, 2), { axis: 'horizontal', index: 4 }, { kind: 'wall' }),
      { axis: 'horizontal', index: 3 },
      { kind: 'door', state: 'closed' },
    );
    drawMemoryTrace(ctx, map, frame, PALETTE, shade, false, false);
    const lined = strokes(ctx.calls).filter((c) => c.lineWidth === wallWidth(40));
    expect(lined).toHaveLength(0);
    expect(strokes(ctx.calls).some((c) => c.strokeStyle === 'fogMemory')).toBe(true);
    const walled = recordingContext();
    drawMemoryTrace(walled, map, frame, PALETTE, shade, false, true);
    expect(
      strokes(walled.calls).filter((c) => c.lineWidth === wallWidth(40)).length,
    ).toBeGreaterThan(0);
  });
});

describe('drawStill with the walls hidden over a picture', () => {
  const picture = {
    source: { name: 'picture' } as unknown as CanvasImageSource,
    width: 1000,
    height: 800,
  };
  const openings: [string, Edge][] = [
    ['a wall', { kind: 'wall' }],
    ['a window', { kind: 'window' }],
    ['a door', { kind: 'door', state: 'closed' }],
    ['a secret door', { kind: 'secretDoor', state: 'closed' }],
  ];
  const drawn = (edge: Edge, wallsShown: boolean, background: typeof picture | null = picture) => {
    const ctx = recordingContext();
    const map = {
      ...paintEdge(blankMap(5, 5), { axis: 'horizontal', index: 7 }, edge),
      wallsShown,
    };
    const frame: Frame = {
      cellPx: 40,
      pixelRatio: 1,
      x: 0,
      y: 0,
      width: 200,
      height: 200,
      range: { column0: 0, column1: 5, row0: 0, row1: 5 },
    };
    drawStill(ctx, map, frame, PALETTE, TEXTURES, { background, edgeFocus: true });
    return ctx.calls;
  };
  const styles = (calls: Call[]) => strokes(calls).map((c) => c.strokeStyle);

  test.each([
    ['a wall', 'wall'],
    ['a window', 'glass'],
  ])('draws %s over a picture unless the map hides its walls', (name, colour) => {
    const edge = openings.find(([label]) => label === name)?.[1] as Edge;
    expect(styles(drawn(edge, true))).toContain(colour);
    expect(styles(drawn(edge, false))).not.toContain(colour);
    expect(styles(drawn(edge, false))).not.toContain('wall');
  });

  test('draws nothing of a wall, nor its nodes, but all the same', () => {
    const calls = drawn({ kind: 'wall' }, false);
    expect(calls.some((c) => c.name === 'fill' && c.fillStyle === 'gold')).toBe(false);
    expect(drawn({ kind: 'wall' }, true).some((c) => c.fillStyle === 'gold')).toBe(true);
  });

  test.each([
    ['a door', 'door'],
    ['a secret door', 'previewSecret'],
  ])('keeps drawing %s, as a badge without the wall around it', (name, colour) => {
    const edge = openings.find(([label]) => label === name)?.[1] as Edge;
    const hidden = drawn(edge, false);
    expect(styles(hidden)).toContain(colour);
    expect(styles(hidden)).not.toContain('wall');
    expect(hidden.some((c) => c.name === 'arc')).toBe(true);
    expect(styles(drawn(edge, true))).toContain('wall');
  });

  test('hides a diagonal wall with the others, and draws it when the map shows them', () => {
    const crossedAt = (wallsShown: boolean) => {
      const ctx = recordingContext();
      const plain = blankMap(5, 5);
      const map = {
        ...plain,
        diagonals: plain.diagonals.map((d, i) => (i === 7 ? 'slash' : d)),
        wallsShown,
      };
      const frame: Frame = {
        cellPx: 40,
        pixelRatio: 1,
        x: 0,
        y: 0,
        width: 200,
        height: 200,
        range: { column0: 0, column1: 5, row0: 0, row1: 5 },
      };
      drawStill(ctx, map, frame, PALETTE, TEXTURES, { background: picture, edgeFocus: true });
      return ctx.calls;
    };
    expect(styles(crossedAt(true))).toContain('wall');
    expect(styles(crossedAt(false))).not.toContain('wall');
  });

  test('draws the walls of a map that hides them when the picture has not come', () => {
    expect(styles(drawn({ kind: 'wall' }, false, null))).toContain('wall');
    expect(styles(drawn({ kind: 'window' }, false, null))).toContain('glass');
  });
});

describe('props in the still layers', () => {
  const OUTLINE = { outline: 'chair' } as unknown as Path2D;
  const PICTURE = {
    x: 0,
    y: 0,
    width: 50,
    height: 50,
    shapes: [
      {
        d: '',
        path: OUTLINE,
        fill: '#000',
        stroke: null,
        strokeWidth: 1,
        opacity: 1,
        dash: [],
        cap: 'butt' as const,
        dx: 0,
        dy: 0,
      },
    ],
  };
  const furnished = (): GridMap => ({
    ...blankMap(5, 5),
    props: [{ id: 'a', propId: 'chair', x: 2, y: 2, rotation: 0 }],
  });
  const drawWith = (map: GridMap, textures = { ...TEXTURES, props: () => PICTURE }) => {
    const ctx = recordingContext();
    const frame: Frame = {
      cellPx: 40,
      pixelRatio: 1,
      x: 0,
      y: 0,
      width: 200,
      height: 200,
      range: { column0: 0, column1: 5, row0: 0, row1: 5 },
    };
    drawStill(ctx, map, frame, PALETTE, textures, {});
    return ctx.calls;
  };

  test('are drawn over the terrain and under the grid and the walls', () => {
    const calls = drawWith(paintTerrain(furnished(), { x: 0, y: 0 }, 'water', 1));
    const icon = calls.findIndex((call) => call.name === 'fill' && call.args[0] === OUTLINE);
    const terrain = calls.findIndex((call) => String(call.fillStyle).includes('water'));
    const grid = calls.findIndex((call) => call.name === 'stroke' && call.strokeStyle === 'grid');
    expect(terrain).toBeGreaterThan(-1);
    expect(icon).toBeGreaterThan(terrain);
    expect(grid).toBeGreaterThan(icon);
  });

  test('are not drawn for a map without them', () => {
    const calls = drawWith(blankMap(5, 5));
    expect(calls.some((call) => call.name === 'fill' && call.args[0] === OUTLINE)).toBe(false);
  });
});

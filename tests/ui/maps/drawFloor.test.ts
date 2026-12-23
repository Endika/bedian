import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { paintEdge, paintTerrain } from '../../../src/application/board/editor/commands/paint';
import { horizontalIndex, verticalIndex } from '../../../src/domain/board/edges';
import type { Edge, GridMap, Material } from '../../../src/domain/board/GridMap';
import type { Frame, Palette } from '../../../src/ui/maps/drawContext';
import { drawFloor } from '../../../src/ui/maps/drawFloor';
import { type Call, type FakeGradient, PALETTE, recordingContext, TEXTURES } from './fakeContext';

const COLOURS: Palette = {
  ...PALETTE,
  ground: 'rgb(10, 20, 30)',
  difficult: 'rgb(40, 50, 60)',
  water: 'rgb(70, 80, 90)',
  impassable: 'rgb(100, 110, 120)',
};

const frameOf = (map: GridMap, over: Partial<Frame> = {}): Frame => ({
  cellPx: 40,
  pixelRatio: 1,
  x: 0,
  y: 0,
  width: map.width * 40,
  height: map.height * 40,
  range: { column0: 0, column1: map.width, row0: 0, row1: map.height },
  ...over,
});

function draw(map: GridMap, over: Partial<Frame> = {}, alpha = 1) {
  const ctx = recordingContext();
  drawFloor(ctx, map, frameOf(map, over), COLOURS, TEXTURES, 40 / 32, alpha);
  return ctx.calls;
}

const setFloor = (map: GridMap, cells: readonly number[], material: Material | null): GridMap => ({
  ...map,
  floor: map.floor.map((current, index) => (cells.includes(index) ? material : current)),
});

const named = (calls: Call[], name: string) => calls.filter((call) => call.name === name);
const cellOf = (x: number, y: number, material: Material | null, map = blankMap(6, 5)) =>
  setFloor(map, [y * map.width + x], material);

type Strip = { rect: string; line: string; gradient: FakeGradient };

/** The strips drawn, in the coordinates of the map: the context is moved to each edge before a strip is filled. */
function strips(calls: Call[]): Strip[] {
  let [tx, ty] = [0, 0];
  const found: Strip[] = [];
  for (const call of calls) {
    const [a = 0, b = 0, c = 0, d = 0] = call.args as number[];
    if (call.name === 'translate') [tx, ty] = [tx + a, ty + b];
    if (call.name !== 'fillRect') continue;
    const gradient = call.fillStyle as FakeGradient;
    const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = gradient.args as number[];
    found.push({
      rect: [a + tx, b + ty, c, d].join(),
      line: [x0 + tx, y0 + ty, x1 + tx, y1 + ty].join(),
      gradient,
    });
  }
  return found;
}
const stripeAt = (calls: Call[], rect: string): FakeGradient =>
  (strips(calls).find((strip) => strip.rect === rect) as Strip).gradient;
const gradients = (calls: Call[]) => named(calls, 'createLinearGradient');

describe('a map without materials', () => {
  test('draws nothing', () => {
    expect(draw(blankMap(6, 5))).toStrictEqual([]);
  });
});

describe('the fill of a material', () => {
  test('is its pattern, scaled with the zoom, over its cells only', () => {
    const map = setFloor(blankMap(6, 5), [7, 8], 'grass');
    const calls = draw(map);
    const fill = named(calls, 'fill');
    expect(fill).toHaveLength(1);
    expect(fill[0]?.fillStyle).toBe(TEXTURES.floor.paint('grass'));
    expect(named(calls, 'scale')[0]?.args).toStrictEqual([1.25, 1.25]);
    const rects = named(calls, 'rect').map((call) => call.args);
    expect(rects).toStrictEqual([
      [40 * 1 * 0.8, 40 * 1 * 0.8, 32, 32],
      [40 * 2 * 0.8, 40 * 1 * 0.8, 32, 32],
    ]);
  });

  test('is one path for each material in the range', () => {
    const map = setFloor(setFloor(blankMap(6, 5), [0], 'sand'), [1], 'wood');
    const fills = named(draw(map), 'fill').map((call) => call.fillStyle);
    expect(fills).toStrictEqual([TEXTURES.floor.paint('sand'), TEXTURES.floor.paint('wood')]);
  });

  test('shows with the alpha it is given, over a picture', () => {
    const calls = draw(cellOf(1, 1, 'grass'), {}, 0.55);
    expect(named(calls, 'fill')[0]?.alpha).toBe(0.55);
    expect(named(calls, 'fillRect').length).toBeGreaterThan(0);
    expect(named(calls, 'fillRect').every((call) => call.alpha === 0.55)).toBe(true);
  });

  test('leaves out the cells outside the range', () => {
    const map = setFloor(blankMap(6, 5), [0, 5], 'grass');
    const calls = draw(map, { range: { column0: 3, column1: 6, row0: 0, row1: 5 } });
    expect(named(calls, 'rect')).toHaveLength(1);
    const none = draw(map, { range: { column0: 2, column1: 4, row0: 2, row1: 4 } });
    expect(none).toStrictEqual([]);
  });
});

describe('the soft edges', () => {
  const lone = () => draw(cellOf(2, 2, 'grass'));

  test('a lone material has a strip on each side of it and one in each cell around it', () => {
    const calls = lone();
    expect(strips(calls)).toHaveLength(8);
    expect(
      strips(calls)
        .map((strip) => strip.rect)
        .sort(),
    ).toStrictEqual([
      '104,80,16,40',
      '120,80,16,40',
      '64,80,16,40',
      '80,104,40,16',
      '80,120,40,16',
      '80,64,40,16',
      '80,80,16,40',
      '80,80,40,16',
    ]);
  });

  test('each strip fades from the border towards the middle of its cell', () => {
    expect(
      strips(lone())
        .map((strip) => strip.line)
        .sort(),
    ).toStrictEqual([
      '120,80,104,80',
      '120,80,136,80',
      '80,120,80,104',
      '80,120,80,136',
      '80,80,64,80',
      '80,80,80,64',
      '80,80,80,96',
      '80,80,96,80',
    ]);
  });

  test('the material gets the colour of the ground around it and the ground that of the material, fading to nothing', () => {
    const calls = lone();
    const stops = (rect: string) => stripeAt(calls, rect).stops;
    expect(stops('104,80,16,40')).toStrictEqual([
      [0, 'rgb(10 20 30 / 0.7)'],
      [1, 'rgb(10 20 30 / 0)'],
    ]);
    expect(stops('120,80,16,40')).toStrictEqual([
      [0, 'rgb(0 0 0 / 0.7)'],
      [1, 'rgb(0 0 0 / 0)'],
    ]);
  });

  test('a plain cell shows the colour of its terrain at the border', () => {
    const colourAround = (terrain: 'difficult' | 'water' | 'impassable') => {
      const calls = draw(paintTerrain(cellOf(2, 2, 'grass'), { x: 3, y: 2 }, terrain, 1));
      return stripeAt(calls, '104,80,16,40').stops[0]?.[1];
    };
    expect(colourAround('difficult')).toBe('rgb(40 50 60 / 0.7)');
    expect(colourAround('water')).toBe('rgb(70 80 90 / 0.7)');
    expect(colourAround('impassable')).toBe('rgb(100 110 120 / 0.7)');
  });

  test('there is no strip between the same material, nor between two plain cells', () => {
    const grass = setFloor(blankMap(6, 5), [...Array(30).keys()], 'grass');
    expect(strips(draw(grass))).toHaveLength(0);
    const mixed = paintTerrain(blankMap(6, 5), { x: 2, y: 2 }, 'water', 3);
    expect(draw(mixed)).toStrictEqual([]);
  });

  test('there is no strip towards the outside of the map', () => {
    expect(strips(draw(cellOf(0, 0, 'grass')))).toHaveLength(4);
    expect(strips(draw(cellOf(5, 4, 'grass')))).toHaveLength(4);
  });

  test('two different materials side by side blend into each other', () => {
    const map = setFloor(setFloor(blankMap(6, 5), [7], 'grass'), [8], 'sand');
    const lines = strips(draw(map)).map((strip) => strip.line);
    expect(lines).toContain('80,40,64,40');
    expect(lines).toContain('80,40,96,40');
  });

  test('the strips of a frame that shows only part of the map are those of its cells', () => {
    const map = cellOf(2, 2, 'grass');
    const calls = draw(map, { range: { column0: 2, column1: 3, row0: 2, row1: 3 } });
    expect(strips(calls)).toHaveLength(4);
  });

  test('a gradient is made once for each colour and direction, and the strips are moved to their edge', () => {
    const calls = draw(setFloor(blankMap(6, 5), [7, 8, 13, 14], 'grass'));
    expect(strips(calls)).toHaveLength(16);
    expect(gradients(calls)).toHaveLength(8);
    expect(named(calls, 'translate').length).toBe(2 * strips(calls).length);
  });

  test('there is no strip across a wall, a door or a window, and the others of the cell stay', () => {
    const wallsOf = (kind: 'wall' | 'door' | 'window' | 'secretDoor') =>
      strips(
        draw(
          paintEdge(cellOf(2, 2, 'grass'), { axis: 'vertical', index: verticalIndex(6, 3, 2) }, {
            kind,
          } as Edge),
        ),
      );
    for (const kind of ['wall', 'door', 'window', 'secretDoor'] as const) {
      const found = wallsOf(kind);
      expect(found, kind).toHaveLength(6);
      expect(found.some((strip) => strip.rect === '104,80,16,40')).toBe(false);
      expect(found.some((strip) => strip.rect === '120,80,16,40')).toBe(false);
    }
  });

  test('a room with walls all round has no strip at all', () => {
    let room = setFloor(blankMap(6, 5), [8], 'wood');
    for (const edge of [
      { axis: 'vertical', index: verticalIndex(6, 2, 1) },
      { axis: 'vertical', index: verticalIndex(6, 3, 1) },
      { axis: 'horizontal', index: horizontalIndex(6, 2, 1) },
      { axis: 'horizontal', index: horizontalIndex(6, 2, 2) },
    ] as const) {
      room = paintEdge(room, edge, { kind: 'wall' });
    }
    expect(strips(draw(room))).toHaveLength(0);
  });

  test('a cell too small on the screen has no strips, and the pixel ratio counts', () => {
    const map = cellOf(2, 2, 'grass');
    expect(strips(draw(map, { cellPx: 11 }))).toHaveLength(0);
    expect(strips(draw(map, { cellPx: 12 }))).toHaveLength(8);
    expect(strips(draw(map, { cellPx: 6, pixelRatio: 2 }))).toHaveLength(8);
    expect(strips(draw(map, { cellPx: 5, pixelRatio: 2 }))).toHaveLength(0);
  });
});

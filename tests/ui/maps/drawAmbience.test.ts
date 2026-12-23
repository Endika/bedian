import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import type { AmbienceKind, AmbienceLayer, GridMap } from '../../../src/domain/board/GridMap';
import {
  AMBIENCE_CAPS,
  drawAmbience,
  drawAmbienceGuide,
  hash,
  unit,
} from '../../../src/ui/maps/drawAmbience';
import type { Frame } from '../../../src/ui/maps/drawMap';
import { type Call, recordingContext } from './fakeContext';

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

const layer = (kind: AmbienceKind, cells: number[], intensity = 2): AmbienceLayer => ({
  id: `${kind}-${intensity}`,
  kind,
  intensity,
  cells,
});

const mapOf = (...ambience: AmbienceLayer[]): GridMap => ({ ...blankMap(20, 20), ambience });
const draw = (map: GridMap, time: number, frame = frameOf(map)) => {
  const ctx = recordingContext();
  drawAmbience(ctx, map, frame, time);
  return ctx.calls;
};
const named = (calls: Call[], name: string) => calls.filter((c) => c.name === name);
const all = (from = 0, to = 400) => Array.from({ length: to - from }, (_, i) => from + i);

describe('the hash', () => {
  test('is the same for the same pair and differs for another', () => {
    expect(hash(3, 4)).toBe(hash(3, 4));
    expect(hash(3, 4)).not.toBe(hash(4, 3));
    expect(hash(3, 4)).not.toBe(hash(3, 5));
  });
  test('stays in 32 bits, and unit in 0 up to 1', () => {
    for (let i = 0; i < 200; i++) {
      expect(hash(i, i * 7)).toBeGreaterThanOrEqual(0);
      expect(hash(i, i * 7)).toBeLessThan(2 ** 32);
      expect(unit(i, 1)).toBeGreaterThanOrEqual(0);
      expect(unit(i, 1)).toBeLessThan(1);
    }
  });
  test('spreads: a thousand pairs fall in every tenth of the range', () => {
    const tenths = new Set(Array.from({ length: 1000 }, (_, i) => Math.floor(unit(i, 0) * 10)));
    expect(tenths.size).toBe(10);
  });
});

describe('the whole of it', () => {
  test('is deterministic: the same time draws the same, another time draws something else', () => {
    for (const kind of ['water', 'mist', 'rain', 'dust'] as const) {
      const map = mapOf(layer(kind, all(0, 60)));
      const drawn = (time: number) => JSON.stringify(draw(map, time));
      expect(drawn(4.25), kind).toBe(drawn(4.25));
      expect(drawn(6.5), kind).not.toBe(drawn(4.25));
    }
  });

  test('keeps the state: a save and a restore around all and around each layer', () => {
    const map = mapOf(layer('rain', all(0, 60)), layer('dust', all(60, 90)));
    const calls = draw(map, 1);
    expect(calls[0]?.name).toBe('save');
    expect(calls.at(-1)?.name).toBe('restore');
    expect(named(calls, 'save')).toHaveLength(3);
    expect(named(calls, 'restore')).toHaveLength(3);
  });

  test('draws the layers in order', () => {
    const map = mapOf(layer('rain', all(0, 60)), layer('dust', all(60, 90)));
    const names = draw(map, 1).map((c) => c.name);
    expect(names.indexOf('stroke')).toBeLessThan(names.lastIndexOf('fillRect'));
  });

  test('visits only the cells of the window of the frame', () => {
    const map = mapOf(layer('dust', all(), 3));
    const frame = frameOf(map, { range: { column0: 5, column1: 8, row0: 2, row1: 4 } });
    const rects = named(draw(map, 2, frame), 'fillRect');
    expect(rects.length).toBeGreaterThan(0);
    for (const rect of rects) {
      const [x, y] = rect.args as number[];
      expect((x as number) / 40).toBeGreaterThan(5 - 0.2);
      expect((x as number) / 40).toBeLessThan(8);
      expect((y as number) / 40).toBeGreaterThan(2 - 0.2);
      expect((y as number) / 40).toBeLessThan(4);
    }
  });

  test('draws nothing for a window with none of its cells', () => {
    for (const kind of ['water', 'mist', 'rain', 'dust'] as const) {
      const map = mapOf(layer(kind, [0, 1, 2]));
      const frame = frameOf(map, { range: { column0: 10, column1: 12, row0: 10, row1: 12 } });
      const calls = draw(map, 2, frame).map((c) => c.name);
      expect(
        calls.filter((n) => ['fillRect', 'arc', 'moveTo'].includes(n)),
        kind,
      ).toStrictEqual([]);
    }
  });

  test('a cell above or left of the window is skipped too', () => {
    const map = mapOf(layer('dust', [0, 1, 2, 20, 21, 22, 40, 41, 42], 3));
    const frame = frameOf(map, { range: { column0: 1, column1: 2, row0: 1, row1: 2 } });
    const rects = named(draw(map, 2, frame), 'fillRect');
    for (const rect of rects) {
      const [x, y] = rect.args as number[];
      expect([Math.floor((x as number) / 40), Math.floor((y as number) / 40)]).toStrictEqual([
        1, 1,
      ]);
    }
  });
});

describe('water', () => {
  test('glints white bars, brighter at the top of their wave, never past 0.6', () => {
    const map = mapOf(layer('water', all(), 3));
    const rects = named(draw(map, 1.3), 'fillRect');
    expect(rects.length).toBeGreaterThan(20);
    for (const rect of rects) {
      expect(rect.fillStyle).toBe('#ffffff');
      expect(rect.alpha).toBeGreaterThan(0.2 * 0.2 * 0.6 - 1e-9);
      expect(rect.alpha).toBeLessThanOrEqual(0.6);
      expect(rect.args[2]).toBe(12);
      expect(rect.args[3]).toBeCloseTo(1.8, 10);
    }
  });

  test('a bar is at least a pixel thick on small cells, and scales with the cell', () => {
    const map = mapOf(layer('water', all(), 3));
    const small = named(draw(map, 1.3, frameOf(map, { cellPx: 12 })), 'fillRect')[0];
    expect(small?.args[2]).toBeCloseTo(3.6, 10);
    expect(small?.args[3]).toBe(1);
  });

  test('stays in its cell column and row', () => {
    const map = mapOf(layer('water', [45], 3));
    for (let t = 0; t < 10; t += 0.5) {
      for (const rect of named(draw(map, t), 'fillRect')) {
        const [x, y] = rect.args as number[];
        expect(Math.floor(((x as number) + 0) / 40)).toBeGreaterThanOrEqual(4);
        expect(Math.floor((y as number) / 40)).toBe(2);
      }
    }
  });

  test('a stronger layer has more glints', () => {
    const count = (intensity: number) =>
      named(draw(mapOf(layer('water', all(0, 100), intensity)), 1.3), 'fillRect').length;
    expect(count(1)).toBeLessThan(count(2));
    expect(count(2)).toBeLessThan(count(3));
  });

  test('never draws more than its cap in a frame, whatever the size of the layer', () => {
    const map = mapOf(layer('water', all(), 3));
    for (let t = 0; t < 5; t += 0.37) {
      expect(named(draw(map, t), 'fillRect').length).toBeLessThanOrEqual(AMBIENCE_CAPS.water);
    }
  });
});

describe('mist', () => {
  test('fades each wisp from its heart to nothing at its rim, with the alpha of its strength', () => {
    for (const [intensity, alpha] of [
      [1, 0.09],
      [2, 0.144],
      [3, 0.2],
    ] as const) {
      const map = mapOf(layer('mist', all(0, 5), intensity));
      const calls = draw(map, 3);
      const fills = named(calls, 'fill');
      expect(fills.length).toBeGreaterThan(0);
      const discs = named(calls, 'arc');
      expect(discs).toHaveLength(fills.length);
      fills.forEach((fill, i) => {
        const [x, y, radius] = (discs[i] as Call).args as [number, number, number];
        expect(fill.alpha).toBe(alpha);
        expect(fill.fillStyle).toMatchObject({
          args: [x, y, 0, x, y, radius],
          stops: [
            [0, '#e4ecf2'],
            [0.4, '#e4ecf2b3'],
            [0.7, '#e4ecf240'],
            [1, '#e4ecf200'],
          ],
        });
      });
    }
  });

  test('wisps of a small zone reach a little past their cell, and grow as the zone does but stay bounded', () => {
    const radius = (cells: number[]) =>
      named(draw(mapOf(layer('mist', cells)), 3), 'arc')[0]?.args[2] as number;
    expect(radius(all(0, 10))).toBeCloseTo(50.4, 5);
    expect(radius(all())).toBeCloseTo((40 * 1.26) / Math.sqrt(153 / 1024), 5);
    const huge = { ...blankMap(60, 60), ambience: [layer('mist', all(0, 3600))] };
    expect(named(draw(huge, 3), 'arc')[0]?.args[2]).toBe(168);
  });

  test('drifts: the same wisp is somewhere else a while later, within a cell and a half of home', () => {
    const map = mapOf(layer('mist', [105]));
    const at = (t: number) => named(draw(map, t), 'arc')[0]?.args as number[];
    expect(at(0)).not.toStrictEqual(at(8));
    for (let t = 0; t < 30; t += 1.5) {
      const [x, y] = at(t) as [number, number];
      expect(Math.abs(x - 5.5 * 40)).toBeLessThanOrEqual(0.45 * 40 + 1e-9);
      expect(Math.abs(y - 5.5 * 40)).toBeLessThanOrEqual(0.3 * 40 + 1e-9);
    }
  });

  test('never draws more than its cap of wisps', () => {
    const arcs = named(draw(mapOf(layer('mist', all())), 3), 'arc').length;
    expect(arcs).toBeLessThanOrEqual(AMBIENCE_CAPS.mist);
    expect(arcs).toBeGreaterThan(0);
  });
});

describe('rain', () => {
  test('is one path of slanted streaks stroked once, in light blue', () => {
    const calls = draw(mapOf(layer('rain', all(0, 100), 3)), 2.1);
    expect(named(calls, 'beginPath')).toHaveLength(2);
    expect(named(calls, 'stroke')).toHaveLength(1);
    const stroke = named(calls, 'stroke')[0] as Call;
    expect(stroke.strokeStyle).toBe('#bcd4f2');
    expect(stroke.alpha).toBe(0.55);
    expect(stroke.lineWidth).toBe(1);
    const moves = named(calls, 'moveTo');
    const lines = named(calls, 'lineTo');
    expect(moves.length).toBe(lines.length);
    expect(moves.length).toBeGreaterThan(30);
    moves.forEach((move, i) => {
      const [x, y] = move.args as [number, number];
      const [x2, y2] = (lines[i] as Call).args as [number, number];
      expect(x2).toBeCloseTo(x - 40 * 0.32 * 0.18, 10);
      expect(y2).toBeCloseTo(y + 40 * 0.32, 10);
    });
  });

  test('the line is thicker on big cells', () => {
    const map = mapOf(layer('rain', all(0, 10)));
    expect(named(draw(map, 1, frameOf(map, { cellPx: 80 })), 'stroke')[0]?.lineWidth).toBe(2);
  });

  test('falls: the drops move down with time and wrap inside their cell', () => {
    const map = mapOf(layer('rain', [45], 1));
    const ys = [0, 0.1, 0.2, 0.3, 0.4, 0.5].map(
      (t) => named(draw(map, t), 'moveTo')[0]?.args[1] as number,
    );
    expect(new Set(ys).size).toBeGreaterThan(3);
    for (let t = 0; t < 6; t += 0.17) {
      const y = named(draw(map, t), 'moveTo')[0]?.args[1] as number;
      expect(y).toBeGreaterThanOrEqual(2 * 40);
      expect(y).toBeLessThan(2 * 40 + 0.85 * 40);
    }
  });

  test('heavier rain falls faster and has more drops', () => {
    const drops = (intensity: number) =>
      named(draw(mapOf(layer('rain', all(0, 100), intensity)), 1), 'moveTo').length;
    expect(drops(1)).toBeLessThan(drops(2));
    expect(drops(2)).toBeLessThan(drops(3));
    const fallen = (intensity: number) => {
      const map = mapOf(layer('rain', [45], intensity));
      const a = named(draw(map, 0.01), 'moveTo')[0]?.args[1] as number;
      const b = named(draw(map, 0.02), 'moveTo')[0]?.args[1] as number;
      return ((b - a + 34) % 34) / 0.01;
    };
    expect(fallen(1)).toBeLessThan(fallen(3));
  });

  test('never draws more than its cap in a frame', () => {
    for (const intensity of [1, 2, 3]) {
      const map = mapOf(layer('rain', all(), intensity));
      expect(named(draw(map, 2), 'moveTo').length).toBeLessThanOrEqual(AMBIENCE_CAPS.rain);
    }
  });
});

describe('dust', () => {
  const lamp = (over = {}) => ({
    id: 'l',
    x: 5,
    y: 5,
    brightFeet: 10,
    dimFeet: 10,
    color: '#ffcc66',
    flicker: 'none' as const,
    tokenId: null,
    ...over,
  });
  const alphas = (map: GridMap, cells: number[]) =>
    new Set(
      named(draw({ ...map, ambience: [layer('dust', cells, 3)] }, 1), 'fillRect').map(
        (c) => c.alpha,
      ),
    );

  test('motes are small warm squares, at least a pixel and a half', () => {
    const rects = named(draw(mapOf(layer('dust', all(0, 60), 3)), 2), 'fillRect');
    expect(rects.length).toBeGreaterThan(20);
    for (const rect of rects) {
      expect(rect.fillStyle).toBe('#ffe7ae');
      expect(rect.args[2]).toBeCloseTo(1.6, 10);
      expect(rect.args[3]).toBeCloseTo(1.6, 10);
    }
    const small = named(
      draw(mapOf(layer('dust', all(0, 60), 3)), 2, frameOf(blankMap(20, 20), { cellPx: 20 })),
      'fillRect',
    );
    expect(small[0]?.args.slice(2)).toStrictEqual([1.5, 1.5]);
  });

  test('shine more in the light of a lamp than in the dark', () => {
    const dark = Math.max(...alphas(blankMap(20, 20), [105]));
    const lit = Math.max(...alphas({ ...blankMap(20, 20), lights: [lamp()] }, [105]));
    expect(dark).toBeLessThanOrEqual(0.22);
    expect(lit).toBeGreaterThan(0.22);
    expect(lit).toBeLessThanOrEqual(0.7);
  });

  test('count a cell as lit up to the reach of the lamp, bright and dim, and not past it', () => {
    const light = lamp({ x: 5, y: 5, brightFeet: 5, dimFeet: 5 });
    const map = { ...blankMap(20, 20), lights: [light] };
    const best = (cell: number) => Math.max(0, ...alphas(map, [cell]));
    expect(best(5 * 20 + 7)).toBeGreaterThan(0.22);
    expect(best(5 * 20 + 8)).toBeLessThanOrEqual(0.22);
    const two = { ...blankMap(20, 20), lights: [lamp({ x: 0, y: 0 }), light] };
    expect(Math.max(0, ...alphas(two, [5 * 20 + 7]))).toBeGreaterThan(0.22);
  });

  test('drift enough to be seen, and never far from their place', () => {
    const map = mapOf(layer('dust', [105], 3));
    const places = Array.from({ length: 24 }, (_, step) => named(draw(map, step / 2), 'fillRect'));
    expect(places[0]?.length).toBeGreaterThan(0);
    places[0]?.forEach((_, mote) => {
      for (const axis of [0, 1]) {
        const along = places.map((rects) => rects[mote]?.args[axis] as number);
        const span = Math.max(...along) - Math.min(...along);
        expect(span).toBeGreaterThan(0.55 * 40);
        expect(span).toBeLessThanOrEqual(0.6 * 40 + 1e-9);
      }
    });
  });

  test('twinkle: the brightness of a mote changes with time', () => {
    const map = mapOf(layer('dust', [105], 3));
    const seen = new Set<number>();
    for (let t = 0; t < 8; t += 0.5) {
      for (const rect of named(draw(map, t), 'fillRect')) seen.add(rect.alpha);
    }
    expect(seen.size).toBeGreaterThan(4);
    expect(Math.max(...seen)).toBeLessThanOrEqual(0.22);
  });

  test('never draws more than its cap of motes', () => {
    const map = mapOf(layer('dust', all(), 3));
    expect(named(draw(map, 2), 'fillRect').length).toBeLessThanOrEqual(AMBIENCE_CAPS.dust);
  });
});

describe('the guide for the ambience tool', () => {
  const guide = (map: GridMap, frame = frameOf(map)) => {
    const ctx = recordingContext();
    drawAmbienceGuide(ctx, map, frame);
    return ctx.calls;
  };

  test('tints each cell of each layer with the colour of its kind and a strength of its own', () => {
    const map = mapOf(layer('water', [0, 21], 1), layer('dust', [5], 3));
    const rects = named(guide(map), 'fillRect');
    expect(rects.map((r) => [r.fillStyle, r.args])).toStrictEqual([
      ['#3f8fe8', [0, 0, 40, 40]],
      ['#3f8fe8', [40, 40, 40, 40]],
      ['#d9a93a', [200, 0, 40, 40]],
    ]);
    expect(rects.map((r) => r.alpha)).toStrictEqual([0.16, 0.16, 0.28]);
  });

  test('keeps the state and skips the cells outside the window', () => {
    const map = mapOf(layer('mist', [0, 21, 45], 2));
    const frame = frameOf(map, { range: { column0: 1, column1: 2, row0: 1, row1: 2 } });
    const calls = guide(map, frame);
    expect(calls.map((c) => c.name)).toStrictEqual(['save', 'fillRect', 'restore']);
    expect(calls[1]?.args).toStrictEqual([40, 40, 40, 40]);
  });

  test('uses the colour of each kind', () => {
    const colours = (['water', 'mist', 'rain', 'dust'] as const).map(
      (kind) => named(guide(mapOf(layer(kind, [0]))), 'fillRect')[0]?.fillStyle,
    );
    expect(colours).toStrictEqual(['#3f8fe8', '#9fb0bc', '#6a7fd6', '#d9a93a']);
  });
});

describe('the clip of each layer', () => {
  test('is set to the cells of the layer before anything is drawn, as one block per run', () => {
    const map = mapOf(layer('mist', [21, 22, 41, 42]));
    const calls = draw(map, 3);
    const clip = calls.findIndex((c) => c.name === 'clip');
    expect(clip).toBeGreaterThan(-1);
    expect(calls.findIndex((c) => c.name === 'arc')).toBeGreaterThan(clip);
    expect(named(calls.slice(0, clip), 'rect').map((c) => c.args)).toStrictEqual([
      [40, 40, 80, 80],
    ]);
    expect(calls[clip - 1]?.name).toBe('rect');
  });

  test('is its own for every layer, and the blocks follow the zoom', () => {
    const map = mapOf(layer('dust', [0]), layer('rain', [5, 6]));
    const calls = draw(map, 1, frameOf(map, { cellPx: 10 }));
    expect(named(calls, 'clip')).toHaveLength(2);
    expect(named(calls, 'rect').map((c) => c.args)).toStrictEqual([
      [0, 0, 10, 10],
      [50, 0, 20, 10],
    ]);
  });

  test('is worked out again when the map is of another width', () => {
    const mist = layer('mist', [21]);
    draw(mapOf(mist), 0);
    const wide = { ...blankMap(10, 10), ambience: [mist] };
    expect(named(draw(wide, 0), 'rect').map((c) => c.args)).toStrictEqual([[40, 80, 40, 40]]);
  });
});

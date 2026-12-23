import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import type { GridMap } from '../../../src/domain/board/GridMap';
import type { Frame } from '../../../src/ui/maps/drawContext';
import {
  drawProps,
  makePropArt,
  type PropArt,
  type PropPicture,
} from '../../../src/ui/maps/drawProps';
import { recordingContext } from './fakeContext';

const path = (name: string) => ({ name }) as unknown as Path2D;
const SHAPE = {
  d: '',
  path: path('body'),
  fill: '#111',
  stroke: null,
  strokeWidth: 1,
  opacity: 1,
  dash: [],
  cap: 'butt' as const,
  dx: 0,
  dy: 0,
};
const PICTURE: PropPicture = { x: 10, y: 20, width: 100, height: 50, shapes: [SHAPE] };
const art: PropArt = (propId) => (propId === 'dragon' ? null : PICTURE);

const frame = (over: Partial<Frame['range']> = {}): Frame => ({
  cellPx: 40,
  pixelRatio: 1,
  x: 0,
  y: 0,
  width: 400,
  height: 400,
  range: { column0: 0, column1: 10, row0: 0, row1: 10, ...over },
});

const furnished = (...props: GridMap['props'] & object): GridMap => ({
  ...blankMap(10, 10),
  props,
});

const draw = (map: GridMap, over: Partial<Frame['range']> = {}, make: PropArt = art) => {
  const ctx = recordingContext();
  drawProps(ctx, map, frame(over), make);
  return ctx.calls;
};

const names = (calls: { name: string }[]) => calls.map((call) => call.name);
const of = (calls: { name: string; args: unknown[] }[], name: string) =>
  calls.filter((call) => call.name === name).map((call) => call.args);

describe('drawProps', () => {
  test('draws nothing for a map without props', () => {
    expect(draw(blankMap(10, 10))).toStrictEqual([]);
    expect(draw(furnished())).toStrictEqual([]);
  });

  test('centres the view box on the footprint and scales it to fit the cells, as a table of two by one', () => {
    const calls = draw(furnished({ id: 'a', propId: 'table', x: 2, y: 3, rotation: 0 }));
    expect(of(calls, 'translate')[0]).toStrictEqual([120, 140]);
    expect(of(calls, 'scale')).toStrictEqual([[0.8, 0.8]]);
    expect(of(calls, 'translate')[1]).toStrictEqual([-60, -45]);
  });

  test('fits the narrower side, so that a picture never spills out of its cells', () => {
    const tall = draw(furnished({ id: 'a', propId: 'sarcophagus', x: 0, y: 0, rotation: 0 }));
    expect(of(tall, 'scale')).toStrictEqual([[0.4, 0.4]]);
  });

  test('turns the picture with the prop, fitting it to the footprint before it is turned', () => {
    const calls = draw(furnished({ id: 'a', propId: 'table', x: 2, y: 3, rotation: 90 }));
    expect(of(calls, 'translate')[0]).toStrictEqual([100, 160]);
    expect((of(calls, 'rotate')[0] as number[])[0]).toBeCloseTo(Math.PI / 2);
    expect(of(calls, 'scale')).toStrictEqual([[0.8, 0.8]]);
    expect(names(calls).indexOf('rotate')).toBeLessThan(names(calls).indexOf('fill'));
    const half = draw(furnished({ id: 'a', propId: 'table', x: 0, y: 0, rotation: 270 }));
    expect((of(half, 'rotate')[0] as number[])[0]).toBeCloseTo((3 * Math.PI) / 2);
    expect(of(half, 'scale')).toStrictEqual([[0.8, 0.8]]);
  });

  test('paints a shape with its own fill and opacity, shifted by its translate, in its own save', () => {
    const picture: PropPicture = {
      ...PICTURE,
      shapes: [{ ...SHAPE, opacity: 0.4, dx: 3, dy: 4 }],
    };
    const calls = draw(
      furnished({ id: 'a', propId: 'chair', x: 0, y: 0, rotation: 0 }),
      {},
      () => picture,
    );
    const fill = calls.find((call) => call.name === 'fill');
    expect(fill?.args).toStrictEqual([SHAPE.path]);
    expect(fill?.fillStyle).toBe('#111');
    expect(fill?.alpha).toBe(0.4);
    expect(of(calls, 'translate')).toContainEqual([3, 4]);
    expect(names(calls).filter((name) => name === 'stroke')).toHaveLength(0);
    expect(names(calls).filter((name) => name === 'save')).toHaveLength(2);
    expect(names(calls).filter((name) => name === 'restore')).toHaveLength(2);
  });

  test('strokes a shape that has a stroke, with its width, cap and dashes, and does not fill one with none', () => {
    const picture: PropPicture = {
      ...PICTURE,
      shapes: [
        { ...SHAPE, fill: null, stroke: '#abc', strokeWidth: 3, dash: [2, 3], cap: 'round' },
      ],
    };
    const calls = draw(
      furnished({ id: 'a', propId: 'chair', x: 0, y: 0, rotation: 0 }),
      {},
      () => picture,
    );
    expect(names(calls)).not.toContain('fill');
    const stroke = calls.find((call) => call.name === 'stroke');
    expect(stroke?.args).toStrictEqual([SHAPE.path]);
    expect(stroke?.strokeStyle).toBe('#abc');
    expect(stroke?.lineWidth).toBe(3);
    expect(stroke?.dash).toStrictEqual([2, 3]);
  });

  test('draws every prop, in the order of the map', () => {
    const calls = draw(
      furnished(
        { id: 'a', propId: 'chair', x: 0, y: 0, rotation: 0 },
        { id: 'b', propId: 'chair', x: 5, y: 5, rotation: 0 },
      ),
    );
    expect(of(calls, 'translate').filter((_, at) => at % 3 === 0)).toStrictEqual([
      [20, 20],
      [220, 220],
    ]);
  });

  test('paints the rug on the ground before the other props, wherever it is in the map', () => {
    const calls = draw(
      furnished(
        { id: 'a', propId: 'chair', x: 0, y: 0, rotation: 0 },
        { id: 'b', propId: 'rug', x: 5, y: 5, rotation: 0 },
      ),
    );
    expect(of(calls, 'translate').filter((_, at) => at % 3 === 0)).toStrictEqual([
      [240, 260],
      [20, 20],
    ]);
  });

  test('leaves out a prop without a picture, and one the catalogue does not know', () => {
    expect(draw(furnished({ id: 'a', propId: 'dragon', x: 0, y: 0, rotation: 0 }))).toStrictEqual(
      [],
    );
    expect(
      draw(furnished({ id: 'a', propId: 'chair', x: 0, y: 0, rotation: 0 }), {}, () => null),
    ).toStrictEqual([]);
  });

  describe('only those in view', () => {
    const sarcophagus = furnished({ id: 'a', propId: 'sarcophagus', x: 4, y: 4, rotation: 0 });
    const view = (column0: number, column1: number, row0: number, row1: number) =>
      draw(sarcophagus, { column0, column1, row0, row1 }).length > 0;

    test('a prop that touches the range is drawn, even by one cell', () => {
      expect(view(0, 10, 0, 10)).toBe(true);
      expect(view(0, 5, 0, 5)).toBe(true);
      expect(view(4, 10, 5, 10)).toBe(true);
      expect(view(4, 5, 4, 5)).toBe(true);
    });

    test('one that lies wholly beside it, on any side, is not', () => {
      expect(view(5, 10, 0, 10)).toBe(false);
      expect(view(0, 4, 0, 10)).toBe(false);
      expect(view(0, 10, 6, 10)).toBe(false);
      expect(view(0, 10, 0, 4)).toBe(false);
    });
  });
});

describe('makePropArt', () => {
  class FakePath {
    readonly d: string;
    constructor(d: string) {
      this.d = d;
    }
  }
  const drawing = {
    x: 1,
    y: 2,
    width: 3,
    height: 4,
    shapes: [{ ...SHAPE, d: 'M0 0' }],
  };

  test('makes the picture once, with a path for each shape, and hands it out again', () => {
    (globalThis as { Path2D?: unknown }).Path2D = FakePath;
    try {
      let asked = 0;
      const made = makePropArt((id) => {
        asked++;
        return id === 'chair' ? drawing : null;
      });
      const first = made('chair');
      expect(first).toMatchObject({ x: 1, y: 2, width: 3, height: 4 });
      expect(first?.shapes[0]?.path).toBeInstanceOf(FakePath);
      expect((first?.shapes[0]?.path as unknown as FakePath | undefined)?.d).toBe('M0 0');
      expect(made('chair')).toBe(first);
      expect(made('dragon')).toBeNull();
      expect(made('dragon')).toBeNull();
      expect(asked).toBe(2);
    } finally {
      delete (globalThis as { Path2D?: unknown }).Path2D;
    }
  });
});

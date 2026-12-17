import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import type { GridMap } from '../../../src/domain/board/GridMap';
import type { Frame } from '../../../src/ui/maps/drawMap';
import { drawProps, makePropArt, type PropArt } from '../../../src/ui/maps/drawProps';
import { PALETTE, recordingContext } from './fakeContext';

const OUTLINE = { outline: 'drawing' } as unknown as Path2D;
const art: PropArt = (propId) => (propId === 'dragon' ? null : OUTLINE);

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
  drawProps(ctx, map, frame(over), PALETTE, make);
  return ctx.calls;
};

const names = (calls: { name: string }[]) => calls.map((call) => call.name);

describe('drawProps', () => {
  test('draws nothing for a map without props', () => {
    expect(draw(blankMap(10, 10))).toStrictEqual([]);
    expect(draw(furnished())).toStrictEqual([]);
  });

  test('puts a pad of paper on the footprint, a little inside its cells, and its icon in ink over it', () => {
    const calls = draw(furnished({ id: 'a', propId: 'table', x: 2, y: 3, rotation: 0 }));
    const pad = calls.find((call) => call.name === 'fillRect');
    expect(pad?.args).toStrictEqual([82, 122, 76, 36]);
    expect(pad?.fillStyle).toBe('paper');
    expect(pad?.alpha).toBe(0.5);
    const icon = calls.find((call) => call.name === 'fill');
    expect(icon?.fillStyle).toBe('ink');
    expect(icon?.alpha).toBe(1);
    expect(icon?.args).toStrictEqual([OUTLINE]);
  });

  test('centres the icon on the footprint and scales it to the narrower side', () => {
    const calls = draw(furnished({ id: 'a', propId: 'table', x: 2, y: 3, rotation: 0 }));
    expect(
      calls.filter((call) => call.name === 'translate').map((call) => call.args),
    ).toStrictEqual([
      [120, 140],
      [-256, -256],
    ]);
    const [scale] = calls.filter((call) => call.name === 'scale');
    expect((scale?.args[0] as number) * 512).toBeCloseTo(40 * 0.82);
    expect(scale?.args[1]).toBe(scale?.args[0]);
  });

  test('turns the icon with the prop, and the pad takes the swapped footprint', () => {
    const calls = draw(furnished({ id: 'a', propId: 'table', x: 2, y: 3, rotation: 90 }));
    expect(calls.find((call) => call.name === 'rotate')?.args[0]).toBeCloseTo(Math.PI / 2);
    expect(calls.find((call) => call.name === 'fillRect')?.args).toStrictEqual([82, 122, 36, 76]);
    expect(names(calls).indexOf('rotate')).toBeLessThan(names(calls).indexOf('fill'));
    const half = draw(furnished({ id: 'a', propId: 'table', x: 0, y: 0, rotation: 270 }));
    expect(half.find((call) => call.name === 'rotate')?.args[0]).toBeCloseTo((3 * Math.PI) / 2);
  });

  test('draws every prop, in the order of the map, each in its own save and restore', () => {
    const calls = draw(
      furnished(
        { id: 'a', propId: 'chair', x: 0, y: 0, rotation: 0 },
        { id: 'b', propId: 'chair', x: 5, y: 5, rotation: 0 },
      ),
    );
    expect(names(calls).filter((name) => name === 'fill')).toHaveLength(2);
    expect(names(calls).filter((name) => name === 'save')).toHaveLength(2);
    expect(names(calls).filter((name) => name === 'restore')).toHaveLength(2);
    expect(calls.filter((call) => call.name === 'fillRect').map((call) => call.args)).toStrictEqual(
      [
        [2, 2, 36, 36],
        [202, 202, 36, 36],
      ],
    );
  });

  test('leaves out a prop without art, and one the catalogue does not know', () => {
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

  test('makes the outline once and hands it out again', () => {
    (globalThis as { Path2D?: unknown }).Path2D = FakePath;
    try {
      let asked = 0;
      const made = makePropArt((id) => {
        asked++;
        return id === 'chair' ? 'M0 0' : null;
      });
      const first = made('chair') as unknown as FakePath;
      expect(first).toBeInstanceOf(FakePath);
      expect(first.d).toBe('M0 0');
      expect(made('chair')).toBe(first);
      expect(made('dragon')).toBeNull();
      expect(made('dragon')).toBeNull();
      expect(asked).toBe(2);
    } finally {
      delete (globalThis as { Path2D?: unknown }).Path2D;
    }
  });
});

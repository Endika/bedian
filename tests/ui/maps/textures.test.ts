import { afterEach, describe, expect, test, vi } from 'vitest';
import { browserSurface, type MakeSurface, makeTextures } from '../../../src/ui/maps/textures';
import { type Call, PALETTE, recordingContext } from './fakeContext';

afterEach(() => vi.restoreAllMocks());

function surfaces() {
  const made: { width: number; height: number; calls: Call[] }[] = [];
  const make: MakeSurface = (width, height) => {
    const ctx = recordingContext();
    made.push({ width, height, calls: ctx.calls });
    return { canvas: { tile: made.length - 1 } as unknown as CanvasImageSource, ctx };
  };
  return { made, make };
}

describe('makeTextures', () => {
  test('hands out the picture of each prop of the catalogue, with a path for each of its shapes, and none for a prop it does not know', () => {
    class FakePath {
      readonly d: string;
      constructor(d: string) {
        this.d = d;
      }
    }
    vi.stubGlobal('Path2D', FakePath);
    const { props } = makeTextures(recordingContext(), surfaces().make, PALETTE);
    const picture = props('sarcophagus');
    expect(picture?.width).toBe(62);
    expect(picture?.height).toBe(124);
    expect(picture?.shapes.length).toBeGreaterThan(1);
    for (const shape of picture?.shapes ?? []) {
      expect(shape.path).toBeInstanceOf(FakePath);
      expect((shape.path as unknown as FakePath).d).toBe(shape.d);
    }
    expect(props('dragon')).toBeNull();
    vi.unstubAllGlobals();
  });

  test('makes a tile for the ground and each terrain and repeats it as a pattern', () => {
    const target = recordingContext();
    const { made, make } = surfaces();
    const textures = makeTextures(target, make, PALETTE);
    expect(made.map((m) => m.width)).toEqual([128, 64, 64, 64]);
    expect(made.map((m) => m.height)).toEqual([128, 64, 64, 64]);
    const { floor, props: _props, ...tiles } = textures;
    expect(floor.tint('grass')).toBe('#6a9a4a');
    expect(tiles).toEqual({
      ground: { pattern: { tile: 0 } },
      difficult: { pattern: { tile: 1 } },
      water: { pattern: { tile: 2 } },
      impassable: { pattern: { tile: 3 } },
    });
  });

  test('each tile starts from its plain colour over the whole tile', () => {
    const { made, make } = surfaces();
    makeTextures(recordingContext(), make, PALETTE);
    expect(made.map((m) => [m.calls[0]?.fillStyle, m.calls[0]?.args])).toEqual([
      ['ground', [0, 0, 128, 128]],
      ['difficult', [0, 0, 64, 64]],
      ['water', [0, 0, 64, 64]],
      ['impassable', [0, 0, 64, 64]],
    ]);
  });

  test('the tiles are the same every time, and differ from one another', () => {
    const first = surfaces();
    const second = surfaces();
    makeTextures(recordingContext(), first.make, PALETTE);
    makeTextures(recordingContext(), second.make, PALETTE);
    expect(JSON.stringify(first.made)).toBe(JSON.stringify(second.made));
    expect(new Set(first.made.map((m) => JSON.stringify(m.calls.slice(1)))).size).toBe(4);
  });

  test('the parchment fibres wrap around the tile, so it repeats without a seam', () => {
    const { made, make } = surfaces();
    makeTextures(recordingContext(), make, PALETTE);
    const ground = made[0]?.calls ?? [];
    const firstFibre = ground.filter((c) => c.name === 'moveTo').slice(0, 9);
    const [x, y] = (firstFibre[4] as Call).args as [number, number];
    const shifts = [-128, 0, 128].flatMap((dx) => [-128, 0, 128].map((dy) => [dx, dy]));
    firstFibre.forEach((c, at) => {
      const [dx, dy] = shifts[at] as [number, number];
      expect(c.args[0]).toBeCloseTo(x + dx, 9);
      expect(c.args[1]).toBeCloseTo(y + dy, 9);
    });
  });

  test('parchment is faint fibres, mostly dark, then a light grain, and left opaque', () => {
    const { made, make } = surfaces();
    makeTextures(recordingContext(), make, PALETTE);
    const ground = made[0]?.calls ?? [];
    const fibres = ground.filter((c) => c.name === 'stroke');
    expect(fibres).toHaveLength(110);
    expect(fibres.slice(0, 2).map((c) => c.strokeStyle)).toEqual(['groundLight', 'groundDark']);
    expect(fibres.every((c) => c.alpha >= 0.05 && c.alpha < 0.1 && c.lineWidth === 0.75)).toBe(
      true,
    );
    const grains = ground.filter((c) => c.name === 'fillRect').slice(1);
    expect(grains).toHaveLength(220);
    expect(grains.every((c) => c.alpha === 0.12 && c.args[2] === 1)).toBe(true);
    expect(grains.every((c) => Number.isInteger(c.args[0]) && Number.isInteger(c.args[1]))).toBe(
      true,
    );
    expect(ground.filter((c) => c.name === 'fillRect')[1]?.fillStyle).toBe('groundLight');
  });

  test('by night the ground is flagstones, one a cell, in dark joints, each a little lighter or darker', () => {
    const { made, make } = surfaces();
    makeTextures(recordingContext(), make, { ...PALETTE, ground: 'rgb(34, 31, 28)' });
    const ground = made[0]?.calls ?? [];
    expect(ground[0]).toMatchObject({ name: 'fillRect', fillStyle: 'groundDark' });
    const stones = ground.filter((c) => c.name === 'closePath');
    expect(stones).toHaveLength(16);
    const fills = ground.filter((c) => c.name === 'fill');
    expect(fills).toHaveLength(32);
    expect(
      fills.filter((_, at) => at % 2 === 0).every((c) => c.fillStyle === 'rgb(34, 31, 28)'),
    ).toBe(true);
    const tints = fills.filter((_, at) => at % 2 === 1);
    expect(new Set(tints.map((c) => c.fillStyle))).toEqual(new Set(['groundLight', 'groundDark']));
    expect(tints.every((c) => c.alpha >= 0.15 && c.alpha < 0.6)).toBe(true);
    const corners = ground.filter((c) => c.name === 'moveTo').map((c) => c.args as number[]);
    expect(corners[0]?.every((v) => Math.abs(v - 1.5) <= 1.2)).toBe(true);
    expect(corners.some(([x]) => x !== 1.5)).toBe(true);
    const pits = ground.filter((c) => c.name === 'fillRect').slice(1);
    expect(pits).toHaveLength(48);
    expect(pits.every((c) => c.alpha === 0.5 && c.fillStyle === 'groundDark')).toBe(true);
    expect(ground.at(-1)?.name).toBe('fillRect');
  });

  test('rubble has stones with a lit side, water deep patches and ripples, rock blots and cracks', () => {
    const { made, make } = surfaces();
    makeTextures(recordingContext(), make, PALETTE);
    const [, rubble, water, rock] = made.map((m) => m.calls);
    const fills = (calls: Call[] = []) => calls.filter((c) => c.name === 'fill');
    expect(
      fills(rubble)
        .map((c) => c.fillStyle)
        .slice(0, 2),
    ).toEqual(['difficultDetail', 'groundLight']);
    expect(fills(rubble)).toHaveLength(28);
    expect(fills(water)).toHaveLength(10);
    expect(fills(water).every((c) => c.fillStyle === 'waterDeep')).toBe(true);
    expect((water ?? []).filter((c) => c.name === 'quadraticCurveTo')).toHaveLength(7);
    expect((water ?? []).find((c) => c.name === 'stroke')).toMatchObject({
      strokeStyle: 'groundLight',
      alpha: 0.35,
    });
    expect(fills(rock)).toHaveLength(12);
    expect((rock ?? []).filter((c) => c.name === 'lineTo')).toHaveLength(18);
    expect((rock ?? []).find((c) => c.name === 'stroke')?.strokeStyle).toBe('wallCase');
    for (const calls of [rubble, water, rock]) {
      expect(calls?.at(-1)?.name).not.toBe('fillRect');
    }
  });

  test('without an offscreen canvas or a pattern, the plain colours stand in', () => {
    const {
      floor,
      props: _props,
      ...tiles
    } = makeTextures(recordingContext(), () => null, PALETTE);
    expect(tiles).toEqual({
      ground: 'ground',
      difficult: 'difficult',
      water: 'water',
      impassable: 'impassable',
    });
    expect(floor.paint('grass')).toBe('#6a9a4a');
    const { make } = surfaces();
    expect(makeTextures(recordingContext({ patterns: false }), make, PALETTE).water).toBe('water');
  });
});

test('the floor is by night when the ground is dark, and makes no tile until it is asked', () => {
  const { made, make } = surfaces();
  const night = makeTextures(recordingContext(), make, { ...PALETTE, ground: 'rgb(20, 18, 16)' });
  expect(made).toHaveLength(4);
  expect(night.floor.tint('grass')).not.toBe('#6a9a4a');
  expect(makeTextures(recordingContext(), make, PALETTE).floor.tint('grass')).toBe('#6a9a4a');
});

describe('browserSurface', () => {
  test('is a canvas of the size asked for with its 2D context', () => {
    const ctx = recordingContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    const surface = browserSurface(30, 20);
    expect(surface?.ctx).toBe(ctx);
    const element = surface?.canvas as HTMLCanvasElement;
    expect(element.width).toBe(30);
    expect(element.height).toBe(20);
  });

  test('is null without a 2D context', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(browserSurface(30, 20)).toBeNull();
  });
});

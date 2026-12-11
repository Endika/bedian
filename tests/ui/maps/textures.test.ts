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
  test('makes a tile for the ground and each terrain and repeats it as a pattern', () => {
    const target = recordingContext();
    const { made, make } = surfaces();
    const textures = makeTextures(target, make, PALETTE);
    expect(made.map((m) => m.width)).toEqual([128, 64, 64, 64]);
    expect(made.map((m) => m.height)).toEqual([128, 64, 64, 64]);
    expect(textures).toEqual({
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

  test('the blots wrap around the tile, so it repeats without a seam', () => {
    const { made, make } = surfaces();
    makeTextures(recordingContext(), make, PALETTE);
    const ground = made[0]?.calls ?? [];
    const firstBlot = ground.filter((c) => c.name === 'arc').slice(0, 9);
    const [x, y] = (firstBlot[4] as Call).args as [number, number];
    expect(firstBlot.map((c) => [c.args[0], c.args[1]])).toEqual(
      [-128, 0, 128].flatMap((dx) => [-128, 0, 128].map((dy) => [x + dx, y + dy])),
    );
  });

  test('the ground is mottled light and dark at a low alpha, then grained, and left opaque', () => {
    const { made, make } = surfaces();
    makeTextures(recordingContext(), make, PALETTE);
    const ground = made[0]?.calls ?? [];
    const blots = ground.filter((c) => c.name === 'fill');
    expect(blots).toHaveLength(36 * 3);
    expect(blots.slice(0, 4).map((c) => c.fillStyle)).toEqual([
      'groundLight',
      'groundLight',
      'groundLight',
      'groundDark',
    ]);
    expect(blots.every((c) => c.alpha >= 0.02 && c.alpha < 0.045)).toBe(true);
    const radii = ground
      .filter((c) => c.name === 'arc')
      .filter((_, at) => at % 9 === 4)
      .slice(0, 3)
      .map((c) => c.args[2] as number);
    expect(radii[1]).toBeCloseTo((radii[0] as number) * 0.7, 9);
    expect(radii[2]).toBeCloseTo((radii[0] as number) * 0.4, 9);
    const grains = ground.filter((c) => c.name === 'fillRect').slice(1);
    expect(grains).toHaveLength(260);
    expect(grains.every((c) => c.alpha === 0.22 && c.args[2] === 1)).toBe(true);
    expect(grains.every((c) => Number.isInteger(c.args[0]) && Number.isInteger(c.args[1]))).toBe(
      true,
    );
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
    expect(makeTextures(recordingContext(), () => null, PALETTE)).toEqual({
      ground: 'ground',
      difficult: 'difficult',
      water: 'water',
      impassable: 'impassable',
    });
    const { make } = surfaces();
    expect(makeTextures(recordingContext({ patterns: false }), make, PALETTE).water).toBe('water');
  });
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

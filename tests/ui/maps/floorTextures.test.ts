import { describe, expect, test } from 'vitest';
import { MATERIALS } from '../../../src/domain/board/GridMap';
import { makeFloor, swatchOf, tonesOf } from '../../../src/ui/maps/floorTextures';
import type { MakeSurface } from '../../../src/ui/maps/tileKit';
import { type Call, recordingContext } from './fakeContext';

function surfaces() {
  const made: { width: number; height: number; calls: Call[] }[] = [];
  const make: MakeSurface = (width, height) => {
    const ctx = recordingContext();
    made.push({ width, height, calls: ctx.calls });
    return { canvas: { tile: made.length - 1 } as unknown as CanvasImageSource, ctx };
  };
  return { made, make };
}

const argsOf = (call: Call | undefined): [number, number] =>
  (call as Call).args as [number, number];

describe('tonesOf', () => {
  test('by day a material is its own colours', () => {
    expect(tonesOf('grass', false)).toStrictEqual({
      base: '#6a9a4a',
      light: '#8dbb62',
      dark: '#3f6b2c',
      accent: '#2e5120',
    });
  });

  test('by night the colours are dimmed, lava and ice less than the rest', () => {
    expect(tonesOf('stone', true).base).toBe('#55534d');
    expect(tonesOf('lava', true).base).toBe('#75240a');
    expect(tonesOf('ice', true).base).toBe('#789198');
  });

  test('every material has four hex colours, and no two materials share a ground', () => {
    const grounds = MATERIALS.map((material) => tonesOf(material, false).base);
    expect(new Set(grounds).size).toBe(14);
    for (const material of MATERIALS) {
      for (const colour of Object.values(tonesOf(material, true))) {
        expect(colour).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });
});

test('a swatch runs from the light of a material to its dark', () => {
  expect(swatchOf('grass')).toBe('linear-gradient(135deg, #8dbb62, #6a9a4a 55%, #3f6b2c)');
});

describe('makeFloor', () => {
  test('makes nothing until a material is asked for, then one tile of 64 pixels, kept', () => {
    const { made, make } = surfaces();
    const floor = makeFloor(recordingContext(), make, false);
    expect(made).toHaveLength(0);
    const first = floor.paint('grass');
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ width: 64, height: 64 });
    expect(first).toStrictEqual({ pattern: { tile: 0 } });
    expect(floor.paint('grass')).toBe(first);
    expect(made).toHaveLength(1);
    floor.paint('sand');
    expect(made).toHaveLength(2);
  });

  test('the plain colour of a material is its ground, by day and by night', () => {
    const day = makeFloor(recordingContext(), surfaces().make, false);
    const night = makeFloor(recordingContext(), surfaces().make, true);
    expect(day.tint('wood')).toBe(tonesOf('wood', false).base);
    expect(night.tint('wood')).toBe(tonesOf('wood', true).base);
  });

  test('falls back to the plain colour when there is no surface or no pattern', () => {
    const none = makeFloor(recordingContext(), () => null, false);
    expect(none.paint('mud')).toBe(tonesOf('mud', false).base);
    const { make } = surfaces();
    const unpatterned = makeFloor(recordingContext({ patterns: false }), make, false);
    expect(unpatterned.paint('mud')).toBe(tonesOf('mud', false).base);
  });

  test('each tile is the same every time and differs from every other material', () => {
    const first = surfaces();
    const second = surfaces();
    const a = makeFloor(recordingContext(), first.make, false);
    const b = makeFloor(recordingContext(), second.make, false);
    for (const material of MATERIALS) {
      a.paint(material);
      b.paint(material);
    }
    expect(JSON.stringify(first.made)).toBe(JSON.stringify(second.made));
    expect(new Set(first.made.map((tile) => JSON.stringify(tile.calls))).size).toBe(14);
  });

  test('every tile starts from the ground of its material over the whole tile', () => {
    const { made, make } = surfaces();
    const floor = makeFloor(recordingContext(), make, false);
    for (const material of MATERIALS) floor.paint(material);
    made.forEach((tile, at) => {
      const ground = tonesOf(MATERIALS[at] as (typeof MATERIALS)[number], false);
      const [first] = tile.calls;
      expect(first?.name).toBe('fillRect');
      expect(first?.args).toStrictEqual([0, 0, 64, 64]);
      expect([ground.base, ground.accent, ground.dark]).toContain(first?.fillStyle);
    });
  });

  test('the grass blades wrap around the tile, so it repeats without a seam', () => {
    const { made, make } = surfaces();
    makeFloor(recordingContext(), make, false).paint('grass');
    const starts = (made[0]?.calls ?? []).filter((call) => call.name === 'moveTo');
    const BLOTS = 24 * 9;
    const blades = starts.slice(BLOTS);
    expect(blades).toHaveLength(130 * 9);
    const shifts = [-64, 0, 64].flatMap((dx) => [-64, 0, 64].map((dy) => [dx, dy]));
    for (const first of [0, 9 * 50, 9 * 129]) {
      const [x, y] = argsOf(blades[first + 4]);
      shifts.forEach(([dx, dy], at) => {
        const [bx, by] = argsOf(blades[first + at]);
        expect(bx).toBeCloseTo(x + (dx as number), 9);
        expect(by).toBeCloseTo(y + (dy as number), 9);
      });
    }
  });

  test('stays inside the budget of calls: a tile is a few hundred to a few thousand', () => {
    const { made, make } = surfaces();
    const floor = makeFloor(recordingContext(), make, false);
    for (const material of MATERIALS) floor.paint(material);
    for (const tile of made) expect(tile.calls.length).toBeLessThan(6000);
  });
});

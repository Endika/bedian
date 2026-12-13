import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  paintEdge,
  paintTerrain,
  placeLight,
} from '../../../src/application/board/editor/EditorCommand';
import { flicker, seedOf } from '../../../src/application/board/flicker';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { withAlpha } from '../../../src/ui/maps/drawEntities';
import { createRenderer, type RenderInput } from '../../../src/ui/maps/renderer';
import type { MakeSurface } from '../../../src/ui/maps/textures';
import { type Call, type FakeGradient, PALETTE, recordingContext, TEXTURES } from './fakeContext';

function setup(make?: MakeSurface) {
  const made: { width: number; height: number; calls: Call[] }[] = [];
  const surfaces: MakeSurface =
    make ??
    ((width, height) => {
      const ctx = recordingContext();
      made.push({ width, height, calls: ctx.calls });
      return { canvas: { surface: made.length } as unknown as CanvasImageSource, ctx };
    });
  return { made, renderer: createRenderer(surfaces) };
}

const map = blankMap(10, 8);
const input = (over: Partial<RenderInput> = {}): RenderInput => ({
  map,
  view: { cellPx: 32, x: 10, y: 20 },
  screen: { width: 800, height: 600 },
  pixelRatio: 2,
  theme: 0,
  palette: PALETTE,
  textures: TEXTURES,
  dark: false,
  time: null,
  ambienceTime: null,
  overlay: { selection: null, cursor: null, tool: 'select', hover: null, run: [], zone: null },
  background: null,
  ...over,
});

const named = (calls: Call[], name: string) => calls.filter((c) => c.name === name);

describe('the cache of the still layers', () => {
  test('a small map is cached whole at the pixel ratio and copied to where the map sits', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input());
    expect(made.map((m) => [m.width, m.height])).toEqual([[640, 512]]);
    expect(named(made[0]?.calls ?? [], 'translate')[0]?.args).toEqual([0, 0]);
    expect(ctx.calls.slice(0, 5).map((c) => [c.name, c.args])).toEqual([
      ['save', []],
      ['scale', [2, 2]],
      ['clearRect', [0, 0, 800, 600]],
      ['drawImage', [{ surface: 1 }, 10, 20, 320, 256]],
      ['restore', []],
    ]);
  });

  test('is drawn again only when what it shows changes; a pan or a cursor just copies it', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input());
    renderer.render(ctx, input({ view: { cellPx: 32, x: 60, y: 0 } }));
    renderer.render(ctx, input({ overlay: { ...input().overlay, cursor: { x: 1, y: 1 } } }));
    expect(renderer.stats()).toEqual({ whole: 1, part: 0 });
    expect(named(ctx.calls, 'drawImage').map((c) => c.args.slice(1, 3))).toEqual([
      [10, 20],
      [60, 0],
      [10, 20],
    ]);
    const walled = paintEdge(map, { axis: 'vertical', index: 1 }, { kind: 'wall' });
    renderer.render(ctx, input({ map: walled }));
    expect(renderer.stats()).toEqual({ whole: 1, part: 1 });
    expect(made).toHaveLength(1);
    const clip = named(made[0]?.calls ?? [], 'rect').at(-1);
    expect(clip?.args).toEqual([0, 0, 96, 64]);
  });

  test('a new zoom draws it again on a new surface of the new size', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input());
    renderer.render(ctx, input({ view: { cellPx: 40, x: 10, y: 20 } }));
    expect(renderer.stats()).toEqual({ whole: 2, part: 0 });
    expect(made.map((m) => [m.width, m.height])).toEqual([
      [640, 512],
      [800, 640],
    ]);
    renderer.render(ctx, input({ view: { cellPx: 40, x: 10, y: 20 }, theme: 1 }));
    expect(made).toHaveLength(2);
    expect(renderer.stats()).toEqual({ whole: 3, part: 0 });
  });

  test('taking up or putting down a wall tool draws it again, with the walls brought forward', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    const walled = paintEdge(map, { axis: 'vertical', index: 1 }, { kind: 'wall' });
    const tool = (id: 'select' | 'wall' | 'door') =>
      input({ map: walled, overlay: { ...input().overlay, tool: id } });
    renderer.render(ctx, tool('select'));
    renderer.render(ctx, tool('wall'));
    renderer.render(ctx, tool('door'));
    expect(renderer.stats()).toEqual({ whole: 2, part: 0 });
    const golds = (calls: Call[]) =>
      calls.filter((c) => c.name === 'fill' && c.fillStyle === 'gold');
    expect(golds(made[0]?.calls ?? [])).toHaveLength(1);
    renderer.render(ctx, tool('select'));
    expect(renderer.stats()).toEqual({ whole: 3, part: 0 });
  });

  test('a big map caches the window, drawn where the map sits and copied at the corner, kept while panning', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    const big: GridMap = blankMap(60, 60);
    renderer.render(ctx, input({ map: big, view: { cellPx: 72, x: -100, y: -50 } }));
    expect(made.map((m) => [m.width, m.height])).toEqual([[1600, 1200]]);
    expect(named(made[0]?.calls ?? [], 'translate')[0]?.args).toEqual([-100, -50]);
    expect(named(ctx.calls, 'drawImage')[0]?.args).toEqual([{ surface: 1 }, 0, 0, 800, 600]);
    renderer.render(ctx, input({ map: big, view: { cellPx: 72, x: -90, y: -50 } }));
    expect(renderer.stats()).toEqual({ whole: 1, part: 1 });
    expect(made).toHaveLength(1);
  });

  test('a pan of a window cache moves what it has and draws only the strips that came into view', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    const big: GridMap = blankMap(60, 60);
    renderer.render(ctx, input({ map: big, view: { cellPx: 72, x: -100, y: -50 } }));
    made[0]?.calls.splice(0);
    renderer.render(ctx, input({ map: big, view: { cellPx: 72, x: -90, y: -50 } }));
    expect(renderer.stats()).toEqual({ whole: 1, part: 1 });
    const calls = made[0]?.calls ?? [];
    const copy = calls.find((c) => c.name === 'drawImage');
    expect(copy?.args).toEqual([{ surface: 1 }, 20, 0, 1600, 1200]);
    expect(copy?.composite).toBe('copy');
    expect(named(calls, 'clip')).toHaveLength(1);
    expect(named(calls, 'clearRect')[0]?.args).toEqual([72, 0, 72, 720]);
    renderer.render(ctx, input({ map: big, view: { cellPx: 72, x: -900, y: -50 } }));
    expect(renderer.stats()).toEqual({ whole: 2, part: 1 });
  });

  test('without an offscreen canvas the still layers are drawn straight on the screen every frame', () => {
    const { renderer } = setup(() => null);
    const ctx = recordingContext();
    renderer.render(ctx, input());
    renderer.render(ctx, input());
    expect(renderer.stats()).toEqual({ whole: 2, part: 0 });
    expect(named(ctx.calls, 'drawImage')).toHaveLength(0);
    expect(named(ctx.calls, 'translate').map((c) => c.args)).toEqual([
      [10, 20],
      [10, 20],
      [10, 20],
      [10, 20],
    ]);
  });
});

describe('the picture under the grid', () => {
  const layer = {
    source: { name: 'picture' } as unknown as CanvasImageSource,
    width: 640,
    height: 512,
  };
  const drawn = (calls: Call[]) =>
    calls.filter((c) => c.name === 'drawImage' && c.args[0] === layer.source);

  test('is drawn into the cache of the still layers, once, and not again while it is the same one', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input({ background: layer }));
    renderer.render(ctx, input({ background: layer, view: { cellPx: 32, x: 40, y: 20 } }));
    expect(renderer.stats()).toEqual({ whole: 1, part: 0 });
    expect(drawn(made[0]?.calls ?? [])).toHaveLength(1);
    expect(drawn(ctx.calls)).toHaveLength(0);
  });

  test('draws the cache again when the picture arrives or goes', () => {
    const { renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input());
    renderer.render(ctx, input({ background: layer }));
    expect(renderer.stats()).toEqual({ whole: 2, part: 0 });
    renderer.render(ctx, input());
    expect(renderer.stats()).toEqual({ whole: 3, part: 0 });
  });

  test('draws the cache again when the grid is placed on it anew', () => {
    const { renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input({ background: layer }));
    renderer.render(
      ctx,
      input({ background: layer, map: { ...map, grid: { ...map.grid, offsetX: 5 } } }),
    );
    expect(renderer.stats()).toEqual({ whole: 2, part: 0 });
  });

  test('is drawn again with the cells that are painted over it', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input({ background: layer }));
    made[0]?.calls.splice(0);
    renderer.render(
      ctx,
      input({ background: layer, map: paintTerrain(map, { x: 2, y: 2 }, 'water', 1) }),
    );
    expect(renderer.stats()).toEqual({ whole: 1, part: 1 });
    expect(drawn(made[0]?.calls ?? [])).toHaveLength(1);
  });

  test('is drawn in the window cache of a big map, for each strip that comes into view', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    const big: GridMap = blankMap(60, 60);
    renderer.render(
      ctx,
      input({ map: big, background: layer, view: { cellPx: 72, x: -100, y: -50 } }),
    );
    expect(drawn(made[0]?.calls ?? [])).toHaveLength(1);
    made[0]?.calls.splice(0);
    renderer.render(
      ctx,
      input({ map: big, background: layer, view: { cellPx: 72, x: -90, y: -50 } }),
    );
    expect(drawn(made[0]?.calls ?? [])).toHaveLength(1);
  });

  test('is drawn straight on the screen when there is no offscreen canvas', () => {
    const { renderer } = setup(() => null);
    const ctx = recordingContext();
    renderer.render(ctx, input({ background: layer }));
    expect(drawn(ctx.calls)).toHaveLength(1);
  });
});

describe('the live layers', () => {
  const lit = placeLight(map, {
    id: 'l',
    x: 2,
    y: 2,
    brightFeet: 10,
    dimFeet: 10,
    color: '#ffcc66',
    flicker: 'torch',
  });

  test('the glows are added up in a buffer half the size of the screen, stretched over the copy as light on the dark table, capped', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input({ map: lit, dark: true, time: 1 }));
    expect(made.map((m) => [m.width, m.height])).toEqual([
      [640, 512],
      [400, 300],
    ]);
    const buffer = made[1]?.calls ?? [];
    expect(buffer.slice(0, 4).map((c) => [c.name, c.args])).toEqual([
      ['save', []],
      ['clearRect', [0, 0, 400, 300]],
      ['scale', [0.5, 0.5]],
      ['translate', [10, 20]],
    ]);
    const glow = buffer.find((c) => c.name === 'fill') as Call;
    expect(glow.composite).toBe('screen');
    const [, core] = (glow.fillStyle as FakeGradient).stops[0] as [number, string];
    const glow0 = flicker('torch', seedOf('l'), 1).intensity;
    expect(core).toBe(withAlpha('#ffcc66', Math.min(1, (0.26 / 0.75) * glow0)));
    expect(named(buffer, 'createRadialGradient')[0]?.args[5]).not.toBe(128);
    const stretched = named(ctx.calls, 'drawImage')[1];
    expect(stretched?.args).toEqual([{ surface: 2 }, 0, 0, 800, 600]);
    expect(stretched?.composite).toBe('screen');
    expect(stretched?.alpha).toBe(0.75);
    renderer.render(ctx, input({ map: lit, dark: true, time: 2 }));
    expect(made).toHaveLength(2);
  });

  test('a steady frame keeps the lights still and washes the parchment', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input({ map: lit }));
    expect(named(made[1]?.calls ?? [], 'createRadialGradient')[0]?.args[5]).toBe(128);
    expect(named(ctx.calls, 'drawImage')[1]?.composite).toBe('multiply');
  });

  test('no lights, no buffer', () => {
    const { made, renderer } = setup();
    renderer.render(recordingContext(), input());
    expect(made).toHaveLength(1);
  });

  test('without a buffer the glows are drawn straight on the screen', () => {
    let count = 0;
    const { renderer } = setup((width, height) => {
      count++;
      return count === 1
        ? { canvas: { width, height } as unknown as CanvasImageSource, ctx: recordingContext() }
        : null;
    });
    const ctx = recordingContext();
    renderer.render(ctx, input({ map: lit, dark: true }));
    const glow = ctx.calls.find((c) => c.name === 'fill' && c.composite === 'screen');
    expect(glow?.fillStyle).toMatchObject({ kind: 'gradient' });
  });

  test('tokens, light marks, the rings of the chosen light and the overlay go on top, at the pixel ratio, where the map sits', () => {
    const { renderer } = setup();
    const ctx = recordingContext();
    renderer.render(
      ctx,
      input({
        map: lit,
        overlay: {
          ...input().overlay,
          selection: { type: 'light', id: 'l' },
          cursor: { x: 0, y: 0 },
        },
      }),
    );
    const stretched = ctx.calls.findIndex(
      (c, at) => c.name === 'drawImage' && at > ctx.calls.findIndex((d) => d.name === 'drawImage'),
    );
    const live = ctx.calls.slice(stretched + 2);
    expect(live.slice(0, 3).map((c) => [c.name, c.args])).toEqual([
      ['save', []],
      ['scale', [2, 2]],
      ['translate', [10, 20]],
    ]);
    expect(live.some((c) => c.name === 'stroke' && c.strokeStyle === 'gold')).toBe(true);
    expect(named(live, 'strokeRect').at(-1)?.strokeStyle).toBe('paper');
    expect(live.at(-1)?.name).toBe('restore');
  });
});

describe('the ambience over the still layers', () => {
  const rainy = {
    ...blankMap(10, 8),
    ambience: [{ id: 'rain-2', kind: 'rain', intensity: 2, cells: [11, 12, 13] }],
  } as GridMap;

  test('draws between the copy of the still layers and the tokens, in map pixels, when it has a time', () => {
    const { renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input({ map: rainy, ambienceTime: 1.5 }));
    const names = ctx.calls.map((c) => c.name);
    const copy = names.indexOf('drawImage');
    const stroke = names.indexOf('stroke');
    expect(stroke).toBeGreaterThan(copy);
    expect(ctx.calls.slice(copy + 2, copy + 5).map((c) => [c.name, c.args])).toEqual([
      ['save', []],
      ['scale', [2, 2]],
      ['translate', [10, 20]],
    ]);
  });

  test('draws nothing when still, so that the map is exactly its still picture', () => {
    const { renderer } = setup();
    const still = recordingContext();
    renderer.render(still, input({ map: rainy, ambienceTime: null }));
    const bare = recordingContext();
    renderer.render(bare, input({ map: { ...rainy, ambience: [] }, ambienceTime: 1.5 }));
    expect(named(still.calls, 'stroke')).toHaveLength(0);
    expect(still.calls.map((c) => [c.name, c.args])).toEqual(
      bare.calls.map((c) => [c.name, c.args]),
    );
  });

  test('tints the painted cells while the ambience tool is in hand, even when still', () => {
    const { renderer } = setup();
    const ctx = recordingContext();
    renderer.render(
      ctx,
      input({
        map: rainy,
        ambienceTime: null,
        overlay: {
          selection: null,
          cursor: null,
          tool: 'ambience',
          hover: null,
          run: [],
          zone: null,
        },
      }),
    );
    expect(named(ctx.calls, 'fillRect').some((c) => c.fillStyle === '#6a7fd6')).toBe(true);
    expect(named(ctx.calls, 'stroke').some((c) => c.strokeStyle === '#bcd4f2')).toBe(false);
    const other = recordingContext();
    renderer.render(other, input({ map: rainy }));
    expect(named(other.calls, 'fillRect').some((c) => c.fillStyle === '#6a7fd6')).toBe(false);
  });
});

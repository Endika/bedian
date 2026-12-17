import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  paintEdge,
  paintTerrain,
  placeLight,
  placeToken,
} from '../../../src/application/board/editor/EditorCommand';
import { flicker, seedOf } from '../../../src/application/board/flicker';
import { fogShadeOf } from '../../../src/application/board/table/fogShade';
import { verticalIndex } from '../../../src/domain/board/edges';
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

  test('the shape tool brings the walls forward like the edge tools do', () => {
    const { renderer } = setup();
    const ctx = recordingContext();
    const walled = paintEdge(map, { axis: 'vertical', index: 1 }, { kind: 'wall' });
    const tool = (id: 'select' | 'wall' | 'shape') =>
      input({ map: walled, overlay: { ...input().overlay, tool: id } });
    renderer.render(ctx, tool('select'));
    renderer.render(ctx, tool('shape'));
    renderer.render(ctx, tool('wall'));
    expect(renderer.stats()).toEqual({ whole: 2, part: 0 });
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

  test('draws the cache again when the grid is hidden or shown, though nothing else changed', () => {
    const { renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input({ background: layer }));
    renderer.render(ctx, input({ background: layer, map: { ...map, gridShown: false } }));
    expect(renderer.stats()).toEqual({ whole: 2, part: 0 });
    renderer.render(ctx, input({ background: layer }));
    expect(renderer.stats()).toEqual({ whole: 3, part: 0 });
  });

  test('draws the cache again when the walls are hidden or shown, though nothing else changed', () => {
    const { renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input({ background: layer }));
    renderer.render(ctx, input({ background: layer, map: { ...map, wallsShown: false } }));
    expect(renderer.stats()).toEqual({ whole: 2, part: 0 });
    renderer.render(ctx, input({ background: layer }));
    expect(renderer.stats()).toEqual({ whole: 3, part: 0 });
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

  test('cuts each glow to the cells the light reaches, so a wall stops it and a window does not', () => {
    const wallOf = (kind: 'wall' | 'window') =>
      Array.from({ length: map.height }, (_, y) => y).reduce(
        (walled, y) =>
          paintEdge(walled, { axis: 'vertical', index: verticalIndex(map.width, 3, y) }, { kind }),
        lit,
      );
    const reachedRight = (drawn: GridMap) => {
      const { made, renderer } = setup();
      renderer.render(recordingContext(), input({ map: drawn }));
      const calls = made[1]?.calls ?? [];
      const clip = calls.findIndex((c) => c.name === 'clip');
      return named(calls.slice(0, clip), 'rect').map(
        (c) => (c.args[0] as number) + (c.args[2] as number),
      );
    };
    expect(Math.max(...reachedRight(wallOf('wall')))).toBe(3 * 32);
    expect(Math.max(...reachedRight(wallOf('window')))).toBeGreaterThan(3 * 32);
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

describe('the fog', () => {
  const shade = fogShadeOf(
    Array.from({ length: 80 }, (_, index) => (index % 3 === 0 ? 'unexplored' : 'visible')),
    10,
    8,
  );
  const lamp = {
    id: 'l',
    x: 2,
    y: 2,
    brightFeet: 10,
    dimFeet: 10,
    color: '#ffcc66',
    flicker: 'none' as const,
  };
  const orc = {
    id: 't',
    x: 1,
    y: 1,
    category: 'medium' as const,
    label: 'Orco',
    kind: 'monster' as const,
    side: 'foe' as const,
    hidden: false,
    monsterId: null,
  };
  const surfaceOf = (c: Call) => (c.args[0] as { surface?: number } | undefined)?.surface;

  test('is a mask of a pixel a cell, softened at four, and laid over the whole map', () => {
    const { made, renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input({ fog: shade }));
    expect(made.map((m) => [m.width, m.height])).toEqual([
      [640, 512],
      [10, 8],
      [40, 32],
    ]);
    expect(named(made[1]?.calls ?? [], 'fillRect')).toHaveLength(27);
    expect(named(made[1]?.calls ?? [], 'fillRect')[0]?.args).toEqual([0, 0, 1, 1]);
    expect(named(made[2]?.calls ?? [], 'drawImage')[0]?.args).toEqual([
      { surface: 2 },
      0,
      0,
      40,
      32,
    ]);
    const laid = ctx.calls.filter((c) => c.name === 'drawImage' && surfaceOf(c) === 3);
    expect(laid.map((c) => c.args)).toEqual([[{ surface: 3 }, 0, 0, 320, 256]]);
    const at = ctx.calls.find((c) => c.name === 'translate' && c.args[0] === 10);
    expect(at).toBeDefined();
  });

  test('repaints every unexplored cell solid over the softened layer, from the blocks kept with it', () => {
    const { renderer } = setup();
    const ctx = recordingContext();
    renderer.render(ctx, input({ fog: shade }));
    const laid = ctx.calls.findIndex((c) => c.name === 'drawImage' && surfaceOf(c) === 3);
    const solid = ctx.calls.filter(
      (c, at) => at > laid && c.name === 'fillRect' && c.fillStyle === 'fog' && c.alpha === 1,
    );
    expect(solid).toHaveLength(27);
    expect(solid[0]?.args).toEqual([0, 0, 32, 32]);
    const again = recordingContext();
    renderer.render(again, input({ fog: shade }));
    expect(named(again.calls, 'fillRect').filter((c) => c.args[2] === 32)).toHaveLength(27);
  });

  test('goes over the glows and under the tokens', () => {
    const { renderer } = setup();
    const lit = placeToken(placeLight(map, lamp), orc);
    const ctx = recordingContext();
    renderer.render(ctx, input({ map: lit, fog: shade }));
    const glows = ctx.calls.findIndex((c) => c.name === 'drawImage' && c.composite === 'multiply');
    const fogAt = ctx.calls.findIndex((c) => c.name === 'drawImage' && surfaceOf(c) === 4);
    const tokens = ctx.calls.findIndex((c) => c.name === 'fillText');
    expect(glows).toBeGreaterThan(-1);
    expect(fogAt).toBeGreaterThan(glows);
    expect(tokens).toBeGreaterThan(fogAt);
  });

  test('is softened once while the shade stays the same, and again for a new one', () => {
    const { made, renderer } = setup();
    renderer.render(recordingContext(), input({ fog: shade }));
    renderer.render(recordingContext(), input({ fog: shade }));
    expect(made).toHaveLength(3);
    renderer.render(recordingContext(), input({ fog: { ...shade } }));
    expect(made).toHaveLength(5);
  });

  test('is softened again when its colour changes', () => {
    const { made, renderer } = setup();
    renderer.render(recordingContext(), input({ fog: shade }));
    renderer.render(
      recordingContext(),
      input({ fog: shade, palette: { ...PALETTE, fog: 'other' } }),
    );
    expect(made).toHaveLength(5);
  });

  test('is softened again when the theme changes, for the remembered is veiled by night as it is not by day', () => {
    const { made, renderer } = setup();
    renderer.render(recordingContext(), input({ fog: shade }));
    renderer.render(recordingContext(), input({ fog: shade, dark: true }));
    expect(made).toHaveLength(5);
  });

  test('keeps the lines of the memory for the night', () => {
    const { renderer } = setup();
    const remembered = fogShadeOf(['explored', 'visible'], 2, 1);
    const traced = (dark: boolean) => {
      const ctx = recordingContext();
      renderer.render(ctx, input({ fog: remembered, dark }));
      return named(ctx.calls, 'stroke').some((c) => c.strokeStyle === 'fogMemory');
    };
    expect(traced(false)).toBe(false);
    expect(traced(true)).toBe(true);
  });

  test('keeps the lines of the memory without the grid when the map hides it over its picture', () => {
    const { renderer } = setup();
    const remembered = fogShadeOf(['explored', 'visible'], 2, 1);
    const picture = { source: {} as CanvasImageSource, width: 100, height: 100 };
    const traced = (over: Partial<RenderInput>) => {
      const ctx = recordingContext();
      renderer.render(ctx, input({ fog: remembered, dark: true, ...over }));
      return named(ctx.calls, 'stroke').some((c) => c.strokeStyle === 'fogMemory');
    };
    expect(traced({ background: picture, map: { ...map, gridShown: false } })).toBe(false);
    expect(traced({ background: picture })).toBe(true);
    expect(traced({ map: { ...map, gridShown: false } })).toBe(true);
  });

  test('keeps the doors in the lines of the memory but not the walls when the map hides them over its picture', () => {
    const { renderer } = setup();
    const remembered = fogShadeOf(['explored', 'visible'], 2, 1);
    const picture = { source: {} as CanvasImageSource, width: 100, height: 100 };
    const walled = paintEdge(
      { ...map, gridShown: false },
      { axis: 'vertical', index: 1 },
      { kind: 'wall' },
    );
    const traced = (over: Partial<RenderInput>) => {
      const ctx = recordingContext();
      renderer.render(ctx, input({ fog: remembered, dark: true, map: walled, ...over }));
      return named(ctx.calls, 'stroke').some((c) => c.strokeStyle === 'fogMemory');
    };
    expect(traced({ background: picture })).toBe(true);
    expect(traced({ background: picture, map: { ...walled, wallsShown: false } })).toBe(false);
    expect(traced({ map: { ...walled, wallsShown: false } })).toBe(true);
  });

  test.each([
    ['the mask', 1],
    ['the softened copy', 2],
  ])('is painted straight on the map, a square a cell, when %s cannot be made', (_, failing) => {
    let count = 0;
    const { renderer } = setup(() => {
      count += 1;
      return count === failing + 1
        ? null
        : { canvas: { surface: count } as never, ctx: recordingContext() };
    });
    const ctx = recordingContext();
    renderer.render(ctx, input({ fog: shade }));
    const squares = named(ctx.calls, 'fillRect').filter((c) => c.args[2] === 32);
    expect(squares).toHaveLength(27);
    expect(squares[0]?.args).toEqual([0, 0, 32, 32]);
    expect(squares[0]?.fillStyle).toBe('fog');
  });

  test('lets the mark of a light through only on a clear cell, while every glow goes under it', () => {
    const { renderer } = setup();
    const lights = placeLight(placeLight(map, lamp), {
      ...lamp,
      id: 'hidden',
      x: 3,
      y: 0,
      color: '#3366ff',
    });
    const ctx = recordingContext();
    renderer.render(ctx, input({ map: lights, fog: shade }));
    const marks = (colour: string) =>
      ctx.calls.filter((c) => c.name === 'fill' && c.fillStyle === colour);
    expect(marks('#ffcc66')).toHaveLength(1);
    expect(marks('#3366ff')).toHaveLength(0);
    const plain = recordingContext();
    renderer.render(plain, input({ map: lights }));
    expect(plain.calls.filter((c) => c.name === 'fill' && c.fillStyle === '#3366ff')).toHaveLength(
      1,
    );
  });

  test('is left out of a map that has none', () => {
    const { made, renderer } = setup();
    renderer.render(recordingContext(), input());
    renderer.render(recordingContext(), input({ fog: null }));
    expect(made).toHaveLength(1);
  });
});

import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  createZone,
  placeLight,
  placeToken,
} from '../../../src/application/board/editor/EditorCommand';
import type { Selection } from '../../../src/application/board/editor/entities';
import { visibleWindow } from '../../../src/application/board/editor/viewport';
import { flicker, seedOf } from '../../../src/application/board/flicker';
import type { GridMap, MapToken, TokenSide, ZoneKind } from '../../../src/domain/board/GridMap';
import {
  drawGlows,
  drawLightGlyphs,
  drawLightRings,
  drawTokens,
  drawZones,
  LABEL_FONT,
  TOKEN_FONT,
  withAlpha,
} from '../../../src/ui/maps/drawEntities';
import type { Frame } from '../../../src/ui/maps/drawMap';
import { type Call, type FakeGradient, PALETTE, recordingContext } from './fakeContext';

const CELL = 40;

type Over = {
  cellPx?: number;
  scrollX?: number;
  scrollY?: number;
  width?: number;
  height?: number;
};

/** The frame of the old scrolling canvas: the map 10 px in from the corner, scrolled by (`scrollX`, `scrollY`). */
function frameOf(map: GridMap, over: Over = {}): Frame {
  const cellPx = over.cellPx ?? CELL;
  const width = over.width ?? map.width * cellPx + 20;
  const height = over.height ?? map.height * cellPx + 20;
  const view = { cellPx, x: 10 - (over.scrollX ?? 0), y: 10 - (over.scrollY ?? 0) };
  return {
    cellPx,
    pixelRatio: 1,
    x: view.x,
    y: view.y,
    width,
    height,
    range: visibleWindow(view, map, { width, height }),
  };
}

type Options = { selection?: Selection | null; time?: number | null; dark?: boolean };

function draw(map: GridMap, over: Over = {}, options: Options = {}) {
  const ctx = recordingContext();
  const frame = frameOf(map, over);
  drawZones(ctx, map, frame, PALETTE);
  const dark = options.dark ?? false;
  drawGlows(ctx, map, frame, {
    time: options.time ?? null,
    dark,
    blend: dark ? 'screen' : 'multiply',
  });
  drawLightRings(ctx, map, frame, PALETTE, options.selection ?? null);
  drawTokens(ctx, map, frame, PALETTE);
  drawLightGlyphs(ctx, map, frame, PALETTE);
  return ctx.calls;
}

const named = (calls: Call[], name: string) => calls.filter((call) => call.name === name);
const texts = (calls: Call[]) => named(calls, 'fillText').map((call) => call.args[0]);
type Arc = [number, number, number, number, number];
const arcs = (calls: Call[]) => named(calls, 'arc').map((call) => call.args as Arc);
const gradients = (calls: Call[]) => named(calls, 'createRadialGradient');

const base = blankMap(8, 6);
const zoneMap = (kind: ZoneKind, cells = [9, 10, 17], name = 'Dardos') =>
  createZone(base, { id: 'z', kind, name, cells });
const light = (over = {}) =>
  placeLight(base, {
    id: 'l0',
    x: 2,
    y: 1,
    brightFeet: 10,
    dimFeet: 20,
    color: '#ffcc66',
    flicker: 'none',
    ...over,
  });
const token = (over = {}, map = base) =>
  placeToken(map, {
    id: 't',
    x: 1,
    y: 1,
    category: 'medium',
    label: 'goblin',
    kind: 'monster',
    side: 'foe',
    hidden: false,
    monsterId: null,
    ...over,
  });
const withSide = (side: TokenSide) => {
  const map = token();
  return { ...map, tokens: [{ ...(map.tokens[0] as MapToken), side }] };
};

/** What was added to the path that one stroke or fill closes: the names of the calls since its beginPath. */
const pathOf = (calls: Call[], at: number): string[] => {
  let start = at;
  while (calls[start]?.name !== 'beginPath') start--;
  return calls.slice(start + 1, at).map((c) => c.name);
};

/** The path behind each stroke with this halo: the paper stroke that comes before the one over it. */
const haloed = (calls: Call[], width: number) =>
  calls
    .map((call, at) => ({ call, at }))
    .filter(
      ({ call }) =>
        call.name === 'stroke' && call.strokeStyle === 'paper' && call.lineWidth === width,
    )
    .map(({ at }) => {
      const later = calls.slice(at + 1).filter((c) => c.name === 'stroke');
      return { path: pathOf(calls, at), over: later[0] as Call, at };
    });

const count = (names: string[], name: string) => names.filter((n) => n === name).length;

describe('zones', () => {
  test('are tinted with their kind colour at a low alpha, in one path', () => {
    const calls = draw(zoneMap('trap'));
    const rects = named(calls, 'rect').filter((c) => c.fillStyle === 'zoneTrap');
    expect(rects.map((c) => c.args)).toEqual([
      [40, 40, 40, 40],
      [80, 40, 40, 40],
      [40, 80, 40, 40],
    ]);
    const fills = named(calls, 'fill').filter((c) => c.fillStyle === 'zoneTrap');
    expect(fills.map((c) => c.alpha)).toEqual([0.24]);
    expect(named(calls, 'fill').filter((c) => c.alpha !== 1 && c.alpha !== 0.24)).toHaveLength(0);
  });

  test('each kind has its own colour', () => {
    const colours = (['trap', 'secret', 'trigger', 'area'] as const).map(
      (kind) => named(draw(zoneMap(kind)), 'fill').find((c) => c.alpha === 0.24)?.fillStyle,
    );
    expect(colours).toEqual(['zoneTrap', 'zoneSecret', 'zoneTrigger', 'zoneArea']);
  });

  test('each kind has its own mark, one path per zone, in ink over a halo of paper', () => {
    const marks = (kind: ZoneKind, cells: number[]) => haloed(draw(zoneMap(kind, cells)), 3.5);
    for (const kind of ['trap', 'secret', 'trigger'] as const) {
      const [one, ...rest] = marks(kind, [9, 10, 17]);
      expect(rest, kind).toHaveLength(0);
      expect(one?.over.strokeStyle, kind).toBe('ink');
      expect(one?.over.lineWidth, kind).toBe(1.5);
    }
    expect(marks('area', [9, 10, 17])).toHaveLength(0);
    const trap = (marks('trap', [9, 10, 17])[0] as { path: string[] }).path;
    expect([count(trap, 'moveTo'), count(trap, 'lineTo')]).toEqual([12, 12]);
    const trigger = (marks('trigger', [9, 10, 17])[0] as { path: string[] }).path;
    expect([count(trigger, 'moveTo'), count(trigger, 'lineTo')]).toEqual([6, 6]);
    const secret = (marks('secret', [9, 10, 17])[0] as { path: string[] }).path;
    expect(count(secret, 'rect')).toBe(12);
    expect(count(secret, 'moveTo')).toBe(0);
  });

  test('the trap is four slashes in a cell, the trigger two bars, the secret four dots', () => {
    const path = (kind: ZoneKind) =>
      (haloed(draw(zoneMap(kind, [0])), 3.5)[0] as { path: string[] }).path;
    expect(count(path('trap'), 'moveTo')).toBe(4);
    expect(count(path('trigger'), 'moveTo')).toBe(2);
    expect(count(path('secret'), 'rect')).toBe(4);
    const trap = named(draw(zoneMap('trap', [0])), 'moveTo').map((c) => c.args);
    expect(trap.slice(0, 4)).toEqual([
      [40 * 0.33, 40],
      [0, 40 * (1 - 0.33)],
      [40 * 0.66, 40],
      [0, 40 * (1 - 0.66)],
    ]);
    const bars = named(draw(zoneMap('trigger', [0])), 'moveTo')
      .filter((c) => c.args[1] === 0 && (c.args[0] === 40 * 0.33 || c.args[0] === 40 * 0.66))
      .map((c) => c.args);
    expect(bars).toEqual([
      [40 * 0.33, 0],
      [40 * 0.66, 0],
    ]);
    const dots = named(draw(zoneMap('secret', [0])), 'rect').slice(1);
    expect(dots.map((c) => c.args)).toEqual([
      [12 - 40 / 28, 12 - 40 / 28, 40 / 14, 40 / 14],
      [12 - 40 / 28, 28 - 40 / 28, 40 / 14, 40 / 14],
      [28 - 40 / 28, 12 - 40 / 28, 40 / 14, 40 / 14],
      [28 - 40 / 28, 28 - 40 / 28, 40 / 14, 40 / 14],
    ]);
    const small = named(draw(zoneMap('secret', [0]), { cellPx: 20 }), 'rect')[1];
    expect(small?.args[2]).toBe(2);
  });

  test('the dots of a secret are filled in ink after their halo', () => {
    const calls = draw(zoneMap('secret', [9]));
    const { at } = haloed(calls, 3.5)[0] as { at: number };
    const dots = calls.slice(at).find((c) => c.name === 'fill');
    expect(dots?.fillStyle).toBe('ink');
    expect(dots?.alpha).toBe(1);
  });

  test('are outlined only where a neighbour is not in the zone, in one path', () => {
    const sides = (cells: number[]) => {
      const outlines = haloed(draw(zoneMap('area', cells)), 4.5);
      expect(outlines).toHaveLength(1);
      return count((outlines[0] as { path: string[] }).path, 'moveTo');
    };
    expect(sides([9])).toBe(4);
    expect(sides([9, 10])).toBe(6);
    expect(sides([0])).toBe(4);
    expect(sides([47])).toBe(4);
    expect(sides([0, 1, 8, 9])).toBe(8);
    expect(sides([9, 17])).toBe(6);
  });

  test('the outline is dashed in the zone colour over a solid halo, and the dash is cleared after', () => {
    const calls = draw(zoneMap('trap', [9]));
    const outline = haloed(calls, 4.5)[0] as { over: Call; at: number };
    expect(outline.over).toMatchObject({ strokeStyle: 'zoneTrap', lineWidth: 2, dash: [5, 3] });
    expect(calls[outline.at]?.dash).toEqual([]);
    const after = calls.slice(outline.at + 2).find((c) => c.name === 'setLineDash');
    expect(after?.args).toEqual([[]]);
  });

  test('are labelled with a chip: a pill of paper edged in the zone colour, the text in ink', () => {
    const calls = draw(zoneMap('secret', [17, 10, 9], 'Archivo'), { cellPx: 80 });
    expect(texts(calls)).toEqual(['S Archivo']);
    const fill = named(calls, 'fillText')[0] as Call;
    expect(fill.args).toEqual(['S Archivo', 83 + 4, 83 + 3]);
    expect(fill.fillStyle).toBe('ink');
    expect(fill.font).toBe(`700 13px ${LABEL_FONT}`);
    const at = calls.indexOf(fill);
    const pill = calls
      .slice(0, at)
      .filter((c) => c.name === 'fill')
      .at(-1) as Call;
    expect(pill.fillStyle).toBe('chip');
    const edge = calls
      .slice(0, at)
      .filter((c) => c.name === 'stroke')
      .at(-1) as Call;
    expect(edge).toMatchObject({ strokeStyle: 'zoneSecret', lineWidth: 1.5 });
    const outline = pathOf(calls, calls.indexOf(pill));
    expect(outline).toEqual([
      'moveTo',
      'lineTo',
      'quadraticCurveTo',
      'lineTo',
      'quadraticCurveTo',
      'lineTo',
      'quadraticCurveTo',
      'lineTo',
      'quadraticCurveTo',
      'closePath',
    ]);
    const corners = calls
      .slice(0, at)
      .filter((c) => c.name === 'moveTo' || c.name === 'lineTo' || c.name === 'quadraticCurveTo')
      .slice(-9)
      .map((c) => c.args);
    const width = 9 * 6 + 8;
    expect(corners).toEqual([
      [83 + 8.5, 83],
      [83 + width - 8.5, 83],
      [83 + width, 83, 83 + width, 83 + 8.5],
      [83 + width, 83 + 17 - 8.5],
      [83 + width, 83 + 17, 83 + width - 8.5, 83 + 17],
      [83 + 8.5, 83 + 17],
      [83, 83 + 17, 83, 83 + 17 - 8.5],
      [83, 83 + 8.5],
      [83, 83, 83 + 8.5, 83],
    ]);
  });

  test('use the letter alone at a small zoom, and nothing when the cell is tiny', () => {
    expect(texts(draw(zoneMap('trap'), { cellPx: 39 }))).toEqual(['T']);
    expect(texts(draw(zoneMap('trap'), { cellPx: 40 }))).toEqual(['T Dardos']);
    expect(texts(draw(zoneMap('trap'), { cellPx: 16 }))).toEqual(['T']);
    expect(texts(draw(zoneMap('trap'), { cellPx: 15 }))).toEqual([]);
    expect(texts(draw(zoneMap('trigger')))[0]).toMatch(/^D /);
    expect(texts(draw(zoneMap('area')))[0]).toMatch(/^A /);
  });

  test('the name is cut with an ellipsis to the cells the label has, and left out when not even two letters fit', () => {
    const long = 'Trampa de dardos envenenados';
    expect(texts(draw(zoneMap('trap', [9], long), { cellPx: 40 }))).toEqual(['T']);
    expect(texts(draw(zoneMap('trap', [9, 10, 11], long), { cellPx: 40 }))).toEqual([
      'T Trampa de …',
    ]);
    expect(texts(draw(zoneMap('trap', [9, 10, 11, 12, 13], long), { cellPx: 40 }))[0]).toBe(
      'T Trampa de dardos env…',
    );
    expect(texts(draw(zoneMap('trap', [9, 10, 11, 12, 13, 14], long), { cellPx: 40 }))).toEqual([
      'T Trampa de dardos envenena…',
    ]);
    expect(texts(draw(zoneMap('trap', [8, 9, 10, 11, 12, 13, 14], long), { cellPx: 40 }))).toEqual([
      'T Trampa de dardos envenenados',
    ]);
  });

  test('the label font grows with the cell between 10 and 13 px', () => {
    const font = (cellPx: number) =>
      (named(draw(zoneMap('trap'), { cellPx }), 'fillText')[0] as Call).font;
    expect(font(16)).toBe(`700 10px ${LABEL_FONT}`);
    expect(font(36)).toBe(`700 12px ${LABEL_FONT}`);
    expect(font(72)).toBe(`700 13px ${LABEL_FONT}`);
  });

  test('the label goes to the first cell nothing else stands on', () => {
    const lit = light({ x: 1, y: 1 });
    const map = createZone(token({ x: 2, y: 1 }, lit), {
      id: 'z',
      kind: 'trap',
      name: 'Dardos',
      cells: [9, 10, 11, 12],
    });
    const label = named(draw(map, { cellPx: 40 }), 'fillText').find((c) =>
      String(c.args[0]).startsWith('T'),
    );
    expect(label?.args).toEqual(['T Dardos', 3 * 40 + 7, 40 + 6]);
  });

  test('two zones never share a cell for their labels', () => {
    const map = createZone(zoneMap('trap', [9, 10]), {
      id: 'y',
      kind: 'area',
      name: 'Sala',
      cells: [9, 10, 11],
    });
    const spots = named(draw(map, { cellPx: 40 }), 'fillText').map((c) => [c.args[1], c.args[2]]);
    expect(spots).toEqual([
      [47, 46],
      [127, 46],
    ]);
  });

  test('a label over a cell another label spills onto is not drawn there', () => {
    const map = createZone(zoneMap('trap', [9, 10, 11], 'Trampa de dardos'), {
      id: 'y',
      kind: 'area',
      name: 'Sala',
      cells: [10, 11],
    });
    expect(texts(draw(map, { cellPx: 40 }))).toEqual(['T Trampa de …']);
  });

  test('no label when every cell of the zone has a token or a light on it', () => {
    const map = createZone(token({ x: 1, y: 1 }, base), {
      id: 'z',
      kind: 'trap',
      name: 'D',
      cells: [9],
    });
    expect(texts(draw(map)).filter((t) => t === 'T' || String(t).startsWith('T '))).toEqual([]);
  });

  test('only the cells in view are tinted, and the label waits for its cell', () => {
    const map = zoneMap('trap', [9, 47]);
    const near = draw(map, { width: 100, height: 100 });
    expect(named(near, 'rect').filter((c) => c.fillStyle === 'zoneTrap')).toHaveLength(1);
    expect(texts(near)).toEqual(['T']);
    const far = draw(map, { scrollX: 300, scrollY: 200, width: 100, height: 100 });
    expect(named(far, 'rect')).toHaveLength(1);
    expect(texts(far)).toEqual([]);
  });

  test('cells above and below the view are skipped without being visited', () => {
    const map = zoneMap('area', [0, 8, 16, 24, 32, 40]);
    const rects = named(draw(map, { scrollY: 60, width: 400, height: 80 }), 'rect').filter(
      (c) => c.fillStyle === 'zoneArea',
    );
    expect(rects.map((c) => c.args[1])).toEqual([40, 80, 120]);
  });

  test('the label is not drawn when the first cell is out of view on any side', () => {
    const map = zoneMap('trap', [27]);
    expect(texts(draw(map, { scrollX: 250, width: 200, height: 300 }))).toEqual([]);
    expect(texts(draw(map, { scrollY: 200, width: 400, height: 300 }))).toEqual([]);
    expect(texts(draw(map, { width: 100, height: 300 }))).toEqual([]);
    expect(texts(draw(map, { width: 400, height: 100 }))).toEqual([]);
    expect(texts(draw(map))).toHaveLength(1);
  });
});

describe('withAlpha', () => {
  test('turns #rrggbb and an alpha into rgb with three decimals', () => {
    expect(withAlpha('#ffcc66', 0.5)).toBe('rgb(255 204 102 / 0.500)');
    expect(withAlpha('#0a0b0c', 0.12345)).toBe('rgb(10 11 12 / 0.123)');
  });
});

describe('glows', () => {
  const stopsOf = (calls: Call[]) =>
    named(calls, 'fill')
      .map((c) => c.fillStyle as FakeGradient)
      .filter((style) => typeof style === 'object' && style.kind === 'gradient');

  test('are a radial gradient from the cell centre to the dim limit, strong to the bright one and gone at the edge', () => {
    const calls = draw(light());
    expect(gradients(calls).map((c) => c.args)).toEqual([[100, 60, 0, 100, 60, 240]]);
    const [gradient] = stopsOf(calls);
    expect(gradient?.stops).toEqual([
      [0, 'rgb(255 204 102 / 0.420)'],
      [1 / 3, 'rgb(255 204 102 / 0.294)'],
      [1, 'rgb(255 204 102 / 0.000)'],
    ]);
    expect(arcs(calls).find((a) => a[2] === 240)).toEqual([100, 60, 240, 0, Math.PI * 2]);
  });

  test('tint the parchment as a wash and add light on the dark table, a little softer', () => {
    const day = named(draw(light()), 'fill').find((c) => c.composite !== 'source-over');
    expect(day?.composite).toBe('multiply');
    const night = draw(light(), {}, { dark: true });
    expect(named(night, 'fill').find((c) => c.composite !== 'source-over')?.composite).toBe(
      'screen',
    );
    expect(stopsOf(night)[0]?.stops[0]).toEqual([0, 'rgb(255 204 102 / 0.340)']);
    const after = named(night, 'fill').at(-1);
    expect(after?.composite).toBe('source-over');
  });

  test('a light with no reach has no glow; the radius in cells is the feet over the feet of a cell', () => {
    expect(gradients(draw(light({ brightFeet: 0, dimFeet: 0 })))).toHaveLength(0);
    expect(gradients(draw(light({ brightFeet: 5, dimFeet: 5 })))[0]?.args[5]).toBe(80);
    expect(gradients(draw(light({ brightFeet: 5, dimFeet: 5 }), { cellPx: 20 }))[0]?.args[5]).toBe(
      40,
    );
    const allBright = stopsOf(draw(light({ brightFeet: 10, dimFeet: 0 })))[0];
    expect(allBright?.stops[1]?.[0]).toBe(1);
  });

  test('flicker with the time when it runs, and stay put when it is null', () => {
    const torch = light({ flicker: 'torch' });
    const glow = flicker('torch', seedOf('l0'), 2.5);
    const moving = draw(torch, {}, { time: 2.5 });
    expect(gradients(moving)[0]?.args[5]).toBeCloseTo(240 * glow.radius, 9);
    expect(stopsOf(moving)[0]?.stops[0]?.[1]).toBe(
      `rgb(255 204 102 / ${(0.42 * glow.intensity).toFixed(3)})`,
    );
    expect(gradients(draw(torch))[0]?.args[5]).toBe(240);
  });

  test('a light whose reach does not touch the view has no glow, one that does has it', () => {
    const map = light({ x: 4, y: 3, brightFeet: 0, dimFeet: 5 });
    const glows = (over: Over) => gradients(draw(map, over)).length;
    expect(glows({ width: 400, height: 300 })).toBe(1);
    expect(glows({ scrollX: 250, width: 100, height: 300 })).toBe(0);
    expect(glows({ scrollX: 100, width: 100, height: 300 })).toBe(1);
    expect(glows({ scrollY: 250, width: 400, height: 100 })).toBe(0);
    expect(glows({ scrollY: 100, width: 400, height: 100 })).toBe(1);
    expect(glows({ scrollX: 0, width: 128, height: 300 })).toBe(0);
    expect(glows({ scrollX: 0, width: 160, height: 300 })).toBe(1);
    expect(glows({ scrollX: 0, scrollY: 0, width: 400, height: 88 })).toBe(0);
    expect(glows({ scrollX: 0, scrollY: 0, width: 400, height: 130 })).toBe(1);
  });

  test('the selected light shows its rings in gold: dashed at the dim limit, solid at the bright one', () => {
    const calls = draw(light(), {}, { selection: { type: 'light', id: 'l0' } });
    const rings = named(calls, 'stroke').filter((c) => c.strokeStyle === 'gold');
    expect(rings.map((c) => [c.dash, c.lineWidth])).toEqual([
      [[5, 3], 1.5],
      [[], 1.5],
    ]);
    const radii = arcs(calls).filter((a) => a[2] === 240 || a[2] === 80);
    expect(radii.map((a) => a[2])).toEqual([240, 240, 80]);
    for (const other of [null, { type: 'light', id: 'x' }, { type: 'zone', id: 'l0' }] as const) {
      expect(
        named(draw(light(), {}, { selection: other }), 'stroke').filter(
          (c) => c.strokeStyle === 'gold',
        ),
      ).toHaveLength(0);
    }
  });

  test('a selected light with no bright or no dim radius leaves that ring out', () => {
    const gold = (over: object) =>
      named(draw(light(over), {}, { selection: { type: 'light', id: 'l0' } }), 'stroke')
        .filter((c) => c.strokeStyle === 'gold')
        .map((c) => c.dash);
    expect(gold({ brightFeet: 0 })).toEqual([[5, 3]]);
    expect(gold({ dimFeet: 0 })).toEqual([[]]);
  });
});

describe('light glyphs', () => {
  test('a disc of the light colour with eight rays, ink over a paper halo', () => {
    const calls = draw(light());
    const disc = arcs(calls).find((a) => a[2] === 40 * 0.16);
    expect(disc).toEqual([100, 60, 6.4, 0, Math.PI * 2]);
    const filled = named(calls, 'fill').find((c) => c.fillStyle === '#ffcc66');
    expect(filled?.alpha).toBe(1);
    const halo = named(calls, 'stroke').find((c) => c.strokeStyle === 'paper' && c.lineWidth === 4);
    expect(halo).toBeDefined();
    const at = calls.indexOf(halo as Call);
    expect(count(pathOf(calls, at), 'moveTo')).toBe(8);
    const first = calls
      .slice(0, at)
      .filter((c) => c.name === 'moveTo')
      .at(-8)?.args;
    expect(first?.[0]).toBeCloseTo(100 + 8.4);
    expect(first?.[1]).toBeCloseTo(60);
    const end = calls
      .slice(0, at)
      .filter((c) => c.name === 'lineTo')
      .at(-8)?.args;
    expect(end?.[0]).toBeCloseTo(100 + 6.4 + 5.6);
    expect(calls[at + 1]).toMatchObject({ name: 'stroke', strokeStyle: 'ink', lineWidth: 2 });
  });

  test('only for a light whose cell is in view', () => {
    const map = light({ x: 7, y: 5, brightFeet: 5, dimFeet: 5 });
    const glyph = (over: Over) => arcs(draw(map, over)).some((a) => a[2] === 6.4);
    expect(glyph({ width: 100, height: 100 })).toBe(false);
    expect(glyph({ width: 400, height: 100 })).toBe(false);
    expect(glyph({ width: 100, height: 400 })).toBe(false);
    expect(glyph({ scrollX: 200, scrollY: 150, width: 100, height: 100 })).toBe(true);
    expect(glyph({ scrollX: 330, scrollY: 150, width: 100, height: 100 })).toBe(false);
    expect(glyph({ scrollX: 200, scrollY: 250, width: 100, height: 100 })).toBe(false);
  });

  test('a carried light is drawn on the cell of its token, glyph and glow', () => {
    const carried = token({ x: 3, y: 2 }, base);
    const lit = {
      ...carried,
      lights: [
        {
          id: 'l',
          x: 0,
          y: 0,
          brightFeet: 5,
          dimFeet: 5,
          color: '#ffcc66',
          flicker: 'none' as const,
          tokenId: 't',
        },
      ],
    };
    const calls = draw(lit);
    expect(
      arcs(calls)
        .find((a) => a[2] === 6.4)
        ?.slice(0, 2),
    ).toEqual([140, 100]);
    expect(gradients(calls)[0]?.args.slice(0, 2)).toEqual([140, 100]);
  });
});

describe('tokens', () => {
  const body = (calls: Call[]) => named(calls, 'fill').find((c) => c.fillStyle === 'tokenBody');
  const bodyArc = (calls: Call[]) => {
    const at = calls.indexOf(body(calls) as Call);
    return calls
      .slice(0, at)
      .filter((c) => c.name === 'arc')
      .at(-1)?.args;
  };

  test('are discs the size of their space, centred on it', () => {
    expect(bodyArc(draw(token()))).toEqual([60, 60, 17, 0, Math.PI * 2]);
    expect(bodyArc(draw(token({ category: 'tiny' })))).toEqual([60, 60, 17, 0, Math.PI * 2]);
    expect(bodyArc(draw(token({ category: 'large' })))).toEqual([80, 80, 37, 0, Math.PI * 2]);
    expect(bodyArc(draw(token({ category: 'huge' })))).toEqual([100, 100, 57, 0, Math.PI * 2]);
  });

  test('have a dark body with a soft shadow under it, and nothing else shadowed', () => {
    const calls = draw(token());
    expect(body(calls)?.shadow).toBe('shadow');
    const shadowed = calls.filter((c) => c.shadow === 'shadow' && c.name !== 'arc');
    expect(shadowed.map((c) => c.name)).toEqual(['beginPath', 'fill']);
    const before = calls.slice(0, calls.indexOf(body(calls) as Call));
    const save = before.map((c) => c.name).lastIndexOf('save');
    expect(calls[save + 1]?.name).toBe('beginPath');
  });

  test('the shadow grows with the token, from a floor', () => {
    const ctx = recordingContext();
    const map = token({ category: 'huge' });
    let seen: number[] = [];
    const watch = new Proxy(ctx, {
      set(target, key, value) {
        if (key === 'shadowBlur' || key === 'shadowOffsetY') seen = [...seen, value];
        return Reflect.set(target, key, value);
      },
    });
    drawTokens(watch, map, frameOf(map), PALETTE);
    expect(seen).toEqual([57 * 0.35, 57 * 0.12]);
    seen = [];
    const tiny = token();
    drawTokens(watch, tiny, frameOf(tiny, { cellPx: 12 }), PALETTE);
    expect(seen).toEqual([3, 1.5]);
  });

  test('are ringed in the colour of their side, edged dark so they read on parchment', () => {
    for (const side of ['party', 'foe', 'neutral', 'ambient'] as const) {
      const calls = draw(withSide(side));
      const colour = `side${side[0]?.toUpperCase()}${side.slice(1)}`;
      const ring = named(calls, 'stroke').find((c) => c.strokeStyle === colour);
      expect(ring?.lineWidth, side).toBeCloseTo(17 * 0.16);
      const at = calls.indexOf(ring as Call);
      expect(
        calls
          .slice(0, at)
          .filter((c) => c.name === 'arc')
          .at(-1)?.args[2],
      ).toBeCloseTo(17 - (17 * 0.16) / 2);
    }
    const edge = named(draw(token()), 'stroke').find(
      (c) => c.strokeStyle === 'tokenEdge' && c.lineWidth === 1.5,
    );
    expect(edge).toBeDefined();
    const thin = named(draw(token(), { cellPx: 16 }), 'stroke').find(
      (c) => c.strokeStyle === 'sideFoe',
    );
    expect(thin?.lineWidth).toBe(2.5);
  });

  test('carry the initial of their name, in capitals, in the display serif', () => {
    const calls = draw(token());
    const initial = named(calls, 'fillText').find((c) => c.args[0] === 'G');
    expect(initial?.args).toEqual(['G', 60, 60 + 17 * 0.06]);
    expect(initial?.fillStyle).toBe('tokenText');
    expect(initial?.font).toBe(`600 18px ${TOKEN_FONT}`);
    expect(named(draw(token({ label: 'ñandú' })), 'fillText').some((c) => c.args[0] === 'Ñ')).toBe(
      true,
    );
    expect(
      named(draw(token({ category: 'gargantuan' })), 'fillText').find((c) => c.args[0] === 'G')
        ?.font,
    ).toBe(`600 34px ${TOKEN_FONT}`);
  });

  test('tell their side apart by shape: disc, triangle, square, diamond', () => {
    const shape = (side: TokenSide) => {
      const calls = draw(withSide(side));
      const after = calls.findIndex((c) => c.name === 'fillText' && c.args[0] === 'G');
      const rest = calls.slice(after);
      return {
        lineTos: rest.filter((c) => c.name === 'lineTo').length,
        closed: rest.filter((c) => c.name === 'closePath').length,
        arcsAfter: rest.filter((c) => c.name === 'arc').length,
      };
    };
    expect(shape('party')).toEqual({ lineTos: 0, closed: 0, arcsAfter: 1 });
    expect(shape('foe')).toEqual({ lineTos: 2, closed: 1, arcsAfter: 0 });
    expect(shape('neutral')).toEqual({ lineTos: 3, closed: 1, arcsAfter: 0 });
    expect(shape('ambient')).toEqual({ lineTos: 3, closed: 1, arcsAfter: 0 });
  });

  test('the markers sit in the top right corner, filled with the side and edged dark', () => {
    const points = (side: TokenSide) => {
      const calls = draw(withSide(side));
      const after = calls.findIndex((c) => c.name === 'fillText' && c.args[0] === 'G');
      return calls
        .slice(after)
        .filter((c) => c.name === 'moveTo' || c.name === 'lineTo')
        .map((c) => c.args);
    };
    expect(points('foe')).toEqual([
      [69, 43],
      [77, 59],
      [61, 59],
    ]);
    expect(points('neutral')).toEqual([
      [61, 43],
      [77, 43],
      [77, 59],
      [61, 59],
    ]);
    expect(points('ambient')).toEqual([
      [69, 43],
      [77, 51],
      [69, 59],
      [61, 51],
    ]);
    const calls = draw(withSide('party'));
    const after = calls.findIndex((c) => c.name === 'fillText');
    const marker = calls.slice(after).find((c) => c.name === 'fill');
    expect(marker?.fillStyle).toBe('sideParty');
    expect(calls.slice(after).find((c) => c.name === 'arc')?.args).toEqual([
      69,
      51,
      8,
      0,
      Math.PI * 2,
    ]);
    expect(calls.slice(after).find((c) => c.name === 'stroke')?.strokeStyle).toBe('tokenEdge');
    const small = draw(token(), { cellPx: 12 });
    const smallAfter = small.findIndex((c) => c.name === 'fillText');
    expect(small.slice(smallAfter).find((c) => c.name === 'moveTo')?.args).toEqual([17, 15]);
  });

  test('an ambient token has a dashed ring; the others are solid', () => {
    const ring = (side: TokenSide) => {
      const colour = `side${side[0]?.toUpperCase()}${side.slice(1)}`;
      return named(draw(withSide(side)), 'stroke').find((c) => c.strokeStyle === colour)?.dash;
    };
    expect(ring('ambient')).toEqual([5, 3]);
    expect(ring('foe')).toEqual([]);
    expect(ring('neutral')).toEqual([]);
  });

  test('a visible token is opaque and carries no eye', () => {
    const calls = draw(token());
    expect(named(calls, 'fill').every((c) => c.alpha === 1)).toBe(true);
    expect(named(calls, 'quadraticCurveTo')).toHaveLength(0);
  });

  test('a hidden token has a translucent body and everything else opaque, and is crossed out with an eye', () => {
    const calls = draw(token({ hidden: true }));
    expect(body(calls)?.alpha).toBe(0.75);
    expect(named(calls, 'fillText').find((c) => c.args[0] === 'G')?.alpha).toBe(1);
    expect(named(calls, 'stroke').every((c) => c.alpha === 1)).toBe(true);
    expect(named(calls, 'quadraticCurveTo')).toHaveLength(4);
    const eye = named(calls, 'quadraticCurveTo').map((c) => c.args);
    expect(eye[0]).toEqual([53, 67 - 9 * 0.95, 62, 67]);
    const halo = named(calls, 'stroke').filter((c) => c.strokeStyle === 'paper');
    expect(halo.map((c) => c.lineWidth)).toEqual([4.5, 4.5, 4.5]);
    const ink = named(calls, 'stroke').filter((c) => c.strokeStyle === 'ink');
    expect(ink.map((c) => c.lineWidth)).toEqual([2, 2, 2]);
    const pupil = arcs(calls).find((a) => a[2] === 9 * 0.3);
    expect(pupil?.slice(0, 2)).toEqual([53, 67]);
    const slash = named(calls, 'lineTo').at(-1)?.args;
    expect(slash).toEqual([62, 67 - 9 * 0.8]);
  });

  test('a token that sticks into the view from outside is drawn, one wholly outside is not', () => {
    const map = token({ category: 'large', x: 4, y: 2 });
    const inView = (over: Over) => body(draw(map, over)) !== undefined;
    expect(inView({ width: 400, height: 300 })).toBe(true);
    expect(inView({ scrollX: 0, width: 170, height: 300 })).toBe(false);
    expect(inView({ scrollX: 0, width: 190, height: 300 })).toBe(true);
    expect(inView({ scrollX: 200, width: 100, height: 300 })).toBe(true);
    expect(inView({ scrollX: 250, width: 100, height: 300 })).toBe(false);
    expect(inView({ scrollY: 0, width: 400, height: 80 })).toBe(false);
    expect(inView({ scrollY: 0, width: 400, height: 110 })).toBe(true);
    expect(inView({ scrollY: 150, width: 400, height: 100 })).toBe(true);
    expect(inView({ scrollY: 200, width: 400, height: 100 })).toBe(false);
  });
});

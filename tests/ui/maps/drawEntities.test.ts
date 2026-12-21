import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  createZone,
  paintEdge,
  placeLight,
  placeToken,
} from '../../../src/application/board/editor/EditorCommand';
import type { Selection } from '../../../src/application/board/editor/entities';
import { visibleWindow } from '../../../src/application/board/editor/viewport';
import { flicker, seedOf } from '../../../src/application/board/flicker';
import type {
  GridMap,
  Light,
  MapToken,
  TokenSide,
  Zone,
  ZoneKind,
} from '../../../src/domain/board/GridMap';
import {
  DIM_ALPHA,
  drawGlows,
  drawLightGlyphs,
  drawLightRings,
  drawTokens,
  drawZoneLabel,
  drawZones,
  GLOW_CAP,
  type GlowOptions,
  glowStops,
  glyphOf,
  LABEL_FONT,
  labelSpots,
  type PortraitOf,
  portraitsFrom,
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

type Options = {
  selection?: Selection | null;
  time?: number | null;
  dark?: boolean;
  reach?: GlowOptions['reach'];
};

const everywhere =
  (map: GridMap): GlowOptions['reach'] =>
  () => [{ x: 0, y: 0, width: map.width, height: map.height }];

function draw(map: GridMap, over: Over = {}, options: Options = {}) {
  const ctx = recordingContext();
  const frame = frameOf(map, over);
  drawZones(ctx, map, frame, PALETTE);
  const dark = options.dark ?? false;
  drawGlows(ctx, map, frame, {
    time: options.time ?? null,
    dark,
    blend: dark ? 'screen' : 'multiply',
    gain: 1,
    reach: options.reach ?? everywhere(map),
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
/** The calls before the first badge of a light or the first token, both of which start with a dark fill. */
const beforeBadges = (calls: Call[]) => {
  const at = calls.findIndex((c) => c.name === 'fill' && c.fillStyle === 'tokenBody');
  return at === -1 ? calls : calls.slice(0, at);
};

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

/** The label chips: the edge stroke of each, where its pill starts (its top left corner) and its font. */
const chips = (calls: Call[]) =>
  calls
    .map((call, index) => ({ call, index }))
    .filter(
      ({ call }) =>
        call.name === 'stroke' &&
        call.lineWidth === 1.5 &&
        String(call.strokeStyle).startsWith('zone'),
    )
    .map(({ call, index }) => {
      const corner = named(calls.slice(0, index), 'quadraticCurveTo').at(-1)?.args as number[];
      return { index, at: corner.slice(0, 2), font: call.font };
    });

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

  test('are labelled with a chip: a pill of paper edged in the zone colour, an icon and the name in ink', () => {
    const calls = draw(zoneMap('secret', [17, 10, 9], 'Archivo'), { cellPx: 80 });
    expect(texts(calls)).toEqual(['Archivo']);
    const fill = named(calls, 'fillText')[0] as Call;
    expect(fill.args[0]).toBe('Archivo');
    expect(fill.args[1]).toBeCloseTo(83 + 4 + 13 * 0.9 + 3);
    expect(fill.args[2]).toBe(83 + 3);
    expect(fill.fillStyle).toBe('ink');
    expect(fill.font).toBe(`700 13px ${LABEL_FONT}`);
    const [chip] = chips(calls);
    expect(chip?.at).toEqual([83, 83]);
    const pill = calls[(chip as { index: number }).index - 1] as Call;
    expect(pill).toMatchObject({ name: 'fill', fillStyle: 'chip' });
    expect(pathOf(calls, calls.indexOf(pill))).toEqual([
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
    const width = 13 * 0.9 + 3 + 7 * 6 + 8;
    const right = named(calls.slice(0, calls.indexOf(pill)), 'lineTo').at(-4)?.args[0] as number;
    expect(right).toBeCloseTo(83 + width - 8.5);
  });

  test('each kind has its own icon, so colour is not the only clue', () => {
    const icon = (kind: ZoneKind) => {
      const calls = draw(zoneMap(kind));
      const { index } = chips(calls)[0] as { index: number };
      return calls
        .slice(
          index + 1,
          calls.findIndex((c, at) => at > index && c.name === 'fillText'),
        )
        .map((c) => c.name)
        .join();
    };
    const icons = (['trap', 'secret', 'trigger', 'area'] as const).map(icon);
    expect(new Set(icons).size).toBe(4);
    expect(icons[1]).toContain('arc');
  });

  test('show the icon alone below 40 px cells, and nothing when the cell is tiny', () => {
    expect(texts(draw(zoneMap('trap'), { cellPx: 39 }))).toEqual([]);
    expect(chips(draw(zoneMap('trap'), { cellPx: 39 }))).toHaveLength(1);
    expect(texts(draw(zoneMap('trap'), { cellPx: 40 }))).toEqual(['Dardos']);
    expect(chips(draw(zoneMap('trap'), { cellPx: 16 }))).toHaveLength(1);
    expect(chips(draw(zoneMap('trap'), { cellPx: 15 }))).toHaveLength(0);
  });

  test('the name is cut with an ellipsis to the cells the label has, and left out when not even three letters fit', () => {
    const long = 'Trampa de dardos envenenados';
    expect(texts(draw(zoneMap('trap', [9], long), { cellPx: 40 }))).toEqual([]);
    expect(texts(draw(zoneMap('trap', [9, 10, 11], long), { cellPx: 40 }))).toEqual([
      'Trampa de …',
    ]);
    expect(texts(draw(zoneMap('trap', [9, 10, 11, 12, 13], long), { cellPx: 40 }))).toEqual([
      'Trampa de dardos env…',
    ]);
    expect(texts(draw(zoneMap('trap', [8, 9, 10, 11, 12, 13, 14], long), { cellPx: 40 }))).toEqual([
      'Trampa de dardos envenenados',
    ]);
  });

  test('the label font grows with the cell between 10 and 13 px', () => {
    const font = (cellPx: number) => chips(draw(zoneMap('trap'), { cellPx }))[0]?.font;
    expect(font(16)).toBe(`700 10px ${LABEL_FONT}`);
    expect(font(36)).toBe(`700 12px ${LABEL_FONT}`);
    expect(font(72)).toBe(`700 13px ${LABEL_FONT}`);
  });

  test('the label goes to the first corner of the zone that nothing else stands on', () => {
    const lit = light({ x: 1, y: 1 });
    const map = createZone(token({ x: 2, y: 1 }, lit), {
      id: 'z',
      kind: 'trap',
      name: 'Dardos',
      cells: [9, 10, 11, 12, 17, 20],
    });
    expect(labelSpots(map).get('z')).toEqual({ x: 4, y: 1, run: 1 });
    expect(chips(draw(map))[0]?.at).toEqual([4 * 40 + 3, 40 + 3]);
    const corners = createZone(base, { id: 'z', kind: 'trap', name: 'D', cells: [9, 10, 17, 18] });
    expect(labelSpots(corners).get('z')).toEqual({ x: 1, y: 1, run: 2 });
    const middle = createZone(token({ x: 1, y: 1 }), {
      id: 'z',
      kind: 'trap',
      name: 'D',
      cells: [9, 10, 11, 18],
    });
    expect(labelSpots(middle).get('z')).toEqual({ x: 3, y: 1, run: 1 });
    const inside = createZone(token({ x: 1, y: 1 }), {
      id: 'z',
      kind: 'trap',
      name: 'D',
      cells: [9, 10, 17],
    });
    expect(labelSpots(inside).get('z')).toEqual({ x: 2, y: 1, run: 1 });
  });

  test('the spots are worked out once per map', () => {
    const map = zoneMap('trap');
    expect(labelSpots(map)).toBe(labelSpots(map));
    expect(labelSpots(zoneMap('trap'))).not.toBe(labelSpots(map));
  });

  test('a label keeps off a cell with a door on its top or left side, and stops its run at a wall', () => {
    const door = { kind: 'door', state: 'closed' } as const;
    const onTop = paintEdge(zoneMap('trap', [9, 10]), { axis: 'horizontal', index: 9 }, door);
    expect(labelSpots(onTop).get('z')).toEqual({ x: 2, y: 1, run: 1 });
    const onLeft = paintEdge(zoneMap('trap', [9, 10]), { axis: 'vertical', index: 10 }, door);
    expect(labelSpots(onLeft).get('z')).toEqual({ x: 2, y: 1, run: 1 });
    const walled = paintEdge(
      zoneMap('trap', [9, 10]),
      { axis: 'vertical', index: 11 },
      {
        kind: 'wall',
      },
    );
    expect(labelSpots(walled).get('z')).toEqual({ x: 1, y: 1, run: 1 });
    const allDoors = paintEdge(zoneMap('trap', [9]), { axis: 'horizontal', index: 9 }, door);
    expect(labelSpots(allDoors).get('z')).toEqual({ x: 1, y: 1, run: 1 });
  });

  test('a chip moves clear of a wall or a door badge on the top or left of its cell', () => {
    const at = (map: GridMap) => chips(draw(map))[0]?.at;
    const wall = { kind: 'wall' } as const;
    const door = { kind: 'door', state: 'closed' } as const;
    const topWall = paintEdge(zoneMap('trap', [9]), { axis: 'horizontal', index: 9 }, wall);
    expect(at(topWall)).toEqual([43, 40 + 4.4 / 2 + 2]);
    const leftWall = paintEdge(zoneMap('trap', [9]), { axis: 'vertical', index: 10 }, wall);
    expect(at(leftWall)).toEqual([40 + 4.4 / 2 + 2, 43]);
    const topDoor = paintEdge(zoneMap('trap', [9]), { axis: 'horizontal', index: 9 }, door);
    expect(at(topDoor)).toEqual([43, 40 + 8 + 2]);
  });

  test('two zones never share a cell for their labels', () => {
    const map = createZone(zoneMap('trap', [9, 10]), {
      id: 'y',
      kind: 'area',
      name: 'Sala',
      cells: [9, 10, 11],
    });
    expect(chips(draw(map)).map((c) => c.at)).toEqual([
      [43, 43],
      [123, 43],
    ]);
  });

  test('a label over a cell another label runs onto is not drawn there', () => {
    const map = createZone(zoneMap('trap', [9, 10, 11], 'Trampa de dardos'), {
      id: 'y',
      kind: 'area',
      name: 'Sala',
      cells: [10, 11],
    });
    expect(texts(draw(map))).toEqual(['Trampa de …']);
    expect(chips(draw(map))).toHaveLength(1);
  });

  test('no label when every cell of the zone has a token or a light on it', () => {
    const map = createZone(token({ x: 1, y: 1 }, base), {
      id: 'z',
      kind: 'trap',
      name: 'D',
      cells: [9],
    });
    expect(chips(draw(map))).toHaveLength(0);
  });

  test('only the cells in view are tinted, and the label waits for its cell', () => {
    const map = zoneMap('trap', [9, 47]);
    const near = draw(map, { width: 100, height: 100 });
    expect(named(near, 'rect').filter((c) => c.fillStyle === 'zoneTrap')).toHaveLength(1);
    expect(chips(near)).toHaveLength(1);
    const far = draw(map, { scrollX: 300, scrollY: 200, width: 100, height: 100 });
    expect(named(far, 'rect')).toHaveLength(1);
    expect(chips(far)).toHaveLength(0);
  });

  test('cells above and below the view are skipped without being visited', () => {
    const map = zoneMap('area', [0, 8, 16, 24, 32, 40]);
    const rects = named(draw(map, { scrollY: 60, width: 400, height: 80 }), 'rect').filter(
      (c) => c.fillStyle === 'zoneArea',
    );
    expect(rects.map((c) => c.args[1])).toEqual([40, 80, 120]);
  });

  test('the label is not drawn when its cell is out of view on any side', () => {
    const map = zoneMap('trap', [27]);
    expect(chips(draw(map, { scrollX: 250, width: 200, height: 300 }))).toEqual([]);
    expect(chips(draw(map, { scrollY: 200, width: 400, height: 300 }))).toEqual([]);
    expect(chips(draw(map, { width: 100, height: 300 }))).toEqual([]);
    expect(chips(draw(map, { width: 400, height: 100 }))).toEqual([]);
    expect(chips(draw(map))).toHaveLength(1);
  });
});

describe('drawZoneLabel', () => {
  test('with `full`, shows the whole name at any zoom', () => {
    const map = zoneMap('trap', [9], 'Trampa de dardos envenenados');
    const zone = map.zones[0] as Zone;
    const ctx = recordingContext();
    drawZoneLabel(ctx, map, zone, { x: 1, y: 1, run: 1 }, 20, PALETTE, true);
    expect(texts(ctx.calls)).toEqual(['Trampa de dardos envenenados']);
    const quiet = recordingContext();
    drawZoneLabel(quiet, map, zone, { x: 1, y: 1, run: 1 }, 20, PALETTE, false);
    expect(texts(quiet.calls)).toEqual([]);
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

  test('are a radial gradient from the cell centre to the dim limit, clipped to the cells it reaches', () => {
    const calls = draw(light());
    expect(gradients(calls).map((c) => c.args)).toEqual([[100, 60, 0, 100, 60, 240]]);
    const [gradient] = stopsOf(calls);
    expect(gradient?.stops.map(([offset]) => offset)).toEqual(
      glowStops(1 / 3).map(([offset]) => offset),
    );
    expect(gradient?.stops[0]).toEqual([0, 'rgb(255 204 102 / 0.420)']);
    expect(gradient?.stops[1]).toEqual([1 / 3, 'rgb(255 204 102 / 0.273)']);
    expect(gradient?.stops.at(-1)).toEqual([1, 'rgb(255 204 102 / 0.000)']);
    expect(arcs(calls).find((a) => a[2] === 240)).toEqual([100, 60, 240, 0, Math.PI * 2]);
    const clip = calls.findIndex((c) => c.name === 'clip');
    expect(calls[clip - 1]).toMatchObject({ name: 'rect', args: [0, 0, 320, 240] });
    expect(calls.slice(clip).find((c) => c.name === 'restore')).toBeDefined();
  });

  test('are cut to the blocks the light reaches, one clip each', () => {
    const map = light();
    const reach = () => [
      { x: 1, y: 2, width: 3, height: 1 },
      { x: 2, y: 3, width: 1, height: 2 },
    ];
    const calls = draw(map, {}, { reach });
    const clip = calls.findIndex((c) => c.name === 'clip');
    const rects = named(calls.slice(0, clip), 'rect').map((c) => c.args);
    expect(rects).toEqual([
      [40, 80, 120, 40],
      [80, 120, 40, 80],
    ]);
    expect(calls[clip - 1]).toMatchObject({ name: 'rect', args: [80, 120, 40, 80] });
    const fill = calls.findIndex((c) => c.name === 'fill' && typeof c.fillStyle === 'object');
    expect(fill).toBeGreaterThan(clip);
    expect(calls.slice(fill).find((c) => c.name === 'restore')).toBeDefined();
    expect(calls[fill]?.composite).toBe('multiply');
  });

  test('a light that reaches no cell has no glow', () => {
    const calls = draw(light(), {}, { reach: () => [] });
    expect(gradients(calls)).toHaveLength(0);
    expect(named(calls, 'clip')).toHaveLength(0);
  });

  test('a map without lights has no glow and no clip', () => {
    expect(named(draw(base), 'clip')).toHaveLength(0);
  });

  test('fade from full at the middle to 65 % at the bright radius, then ease out to nothing', () => {
    const stops = glowStops(0.25);
    expect(stops.map(([offset]) => offset)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(stops[0]?.[1]).toBe(1);
    expect(stops[1]?.[1]).toBe(0.65);
    expect(stops[2]?.[1]).toBeCloseTo(0.65 * (20 / 27), 9);
    expect(stops[3]?.[1]).toBeCloseTo(0.65 * (7 / 27), 9);
    expect(stops[4]?.[1]).toBe(0);
  });

  test('tint the parchment as a wash and add light on the dark table, a little softer', () => {
    const day = named(draw(light()), 'fill').find((c) => c.composite !== 'source-over');
    expect(day?.composite).toBe('multiply');
    const night = draw(light(), {}, { dark: true });
    expect(named(night, 'fill').find((c) => c.composite !== 'source-over')?.composite).toBe(
      'screen',
    );
    expect(stopsOf(night)[0]?.stops[0]).toEqual([0, 'rgb(255 204 102 / 0.260)']);
    const after = named(night, 'fill').at(-1);
    expect(after?.composite).toBe('source-over');
  });

  test('are drawn stronger by the gain, never past full', () => {
    const strength = (gain: number) => {
      const ctx = recordingContext();
      const map = light();
      drawGlows(ctx, map, frameOf(map), {
        time: null,
        dark: false,
        blend: 'screen',
        gain,
        reach: everywhere(map),
      });
      return stopsOf(ctx.calls)[0]?.stops[0]?.[1];
    };
    expect(strength(1 / GLOW_CAP)).toBe('rgb(255 204 102 / 0.560)');
    expect(strength(10)).toBe('rgb(255 204 102 / 1.000)');
    expect(GLOW_CAP).toBe(0.75);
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
    const calls = beforeBadges(draw(light(), {}, { selection: { type: 'light', id: 'l0' } }));
    const rings = named(calls, 'stroke').filter((c) => c.strokeStyle === 'gold');
    expect(rings.map((c) => [c.dash, c.lineWidth])).toEqual([
      [[5, 3], 1.5],
      [[], 1.5],
    ]);
    const radii = arcs(calls).filter((a) => a[2] === 240 || a[2] === 80);
    expect(radii.map((a) => a[2])).toEqual([240, 240, 80]);
    for (const other of [null, { type: 'light', id: 'x' }, { type: 'zone', id: 'l0' }] as const) {
      expect(
        named(beforeBadges(draw(light(), {}, { selection: other })), 'stroke').filter(
          (c) => c.strokeStyle === 'gold',
        ),
      ).toHaveLength(0);
    }
  });

  test('a selected light with no bright or no dim radius leaves that ring out', () => {
    const gold = (over: object) =>
      named(
        beforeBadges(draw(light(over), {}, { selection: { type: 'light', id: 'l0' } })),
        'stroke',
      )
        .filter((c) => c.strokeStyle === 'gold')
        .map((c) => c.dash);
    expect(gold({ brightFeet: 0 })).toEqual([[5, 3]]);
    expect(gold({ dimFeet: 0 })).toEqual([[]]);
  });
});

describe('light glyphs', () => {
  const badge = (calls: Call[]) =>
    arcs(calls).find(
      (a) => a[2] === 12 && named(calls, 'fill').some((c) => c.fillStyle === 'tokenBody'),
    );

  test('are a dark badge edged in gold, a fifth of a cell wide between 7 and 14 px', () => {
    const calls = draw(light());
    expect(badge(calls)).toEqual([100, 60, 12, 0, Math.PI * 2]);
    const fill = named(calls, 'fill').find((c) => c.fillStyle === 'tokenBody');
    const edge = calls[calls.indexOf(fill as Call) + 1];
    expect(edge).toMatchObject({ name: 'stroke', strokeStyle: 'gold', lineWidth: 1.5 });
    const radius = (cellPx: number) =>
      arcs(draw(light(), { cellPx }))
        .filter((a) => a[0] === 2.5 * cellPx)
        .at(-1)?.[2];
    expect(radius(10)).toBe(7);
    expect(radius(80)).toBe(14);
  });

  test('carry a glyph in the light colour, filled and outlined', () => {
    const calls = draw(light());
    const glyph = named(calls, 'fill').find((c) => c.fillStyle === '#ffcc66');
    expect(glyph?.alpha).toBe(1);
    const after = calls[calls.indexOf(glyph as Call) + 1];
    expect(after).toMatchObject({ name: 'stroke', strokeStyle: '#ffcc66', lineWidth: 1.25 });
  });

  test('the glyph is a lantern, a torch, a candle or a star, by the light', () => {
    const at = (over: object) => light(over).lights[0] as Light;
    expect(glyphOf(at({ flicker: 'none' }))).toBe('lantern');
    expect(glyphOf(at({ flicker: 'torch', brightFeet: 20 }))).toBe('torch');
    expect(glyphOf(at({ flicker: 'torch', brightFeet: 5 }))).toBe('candle');
    expect(glyphOf(at({ flicker: 'magic' }))).toBe('magic');
    const shape = (over: object) => {
      const calls = draw(light(over));
      const fill = named(calls, 'fill').find((c) => c.fillStyle === '#ffcc66') as Call;
      return pathOf(calls, calls.indexOf(fill)).join();
    };
    const shapes = [
      shape({ flicker: 'none' }),
      shape({ flicker: 'torch' }),
      shape({ flicker: 'torch', brightFeet: 5 }),
      shape({ flicker: 'magic' }),
    ];
    expect(new Set(shapes).size).toBe(4);
    expect(count(shapes[3]?.split(',') ?? [], 'lineTo')).toBe(7);
  });

  test('step back while the walls are being drawn', () => {
    const ctx = recordingContext();
    const map = light();
    drawLightGlyphs(ctx, map, frameOf(map), PALETTE, true);
    expect(named(ctx.calls, 'fill').every((c) => c.alpha === DIM_ALPHA)).toBe(true);
    expect(ctx.globalAlpha).toBe(1);
  });

  test('only for a light whose cell is in view', () => {
    const map = light({ x: 7, y: 5, brightFeet: 5, dimFeet: 5 });
    const glyph = (over: Over) =>
      named(draw(map, over), 'fill').some((c) => c.fillStyle === 'tokenBody');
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
        .filter((a) => a[2] === 12)
        .map((a) => a.slice(0, 2)),
    ).toEqual([[140, 100]]);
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
  const tokenCalls = (map: GridMap, over: Over = {}, dim = false, portraitOf?: PortraitOf) => {
    const ctx = recordingContext();
    drawTokens(ctx, map, frameOf(map, over), PALETTE, dim, portraitOf);
    return ctx.calls;
  };
  const DIAGONAL = 17 * Math.SQRT1_2;

  test('a token of one cell is a disc as big as its space, centred on it', () => {
    expect(bodyArc(draw(token()))).toEqual([60, 60, 17, 0, Math.PI * 2]);
    expect(bodyArc(draw(token({ category: 'tiny' })))).toEqual([60, 60, 17, 0, Math.PI * 2]);
  });

  test('a big creature stands on a smaller disc, inside gold corners that mark its whole space', () => {
    expect(bodyArc(draw(token({ category: 'large' })))).toEqual([
      80,
      80,
      40 * 0.72,
      0,
      Math.PI * 2,
    ]);
    expect(bodyArc(draw(token({ category: 'huge' }))) as number[]).toEqual([
      100,
      100,
      60 * 0.72,
      0,
      Math.PI * 2,
    ]);
    const calls = tokenCalls(token({ category: 'large' }));
    const gold = named(calls, 'stroke').find((c) => c.strokeStyle === 'gold');
    expect(gold?.lineWidth).toBe(1.5);
    const corners = pathOf(calls, calls.indexOf(gold as Call) - 1);
    expect([count(corners, 'moveTo'), count(corners, 'lineTo')]).toEqual([4, 8]);
    expect(
      named(calls, 'moveTo')
        .slice(0, 2)
        .map((c) => c.args),
    ).toEqual([
      [40 + 2 + 14, 42],
      [120 - 2 - 14, 42],
    ]);
    expect(named(calls, 'stroke')[0]).toMatchObject({ strokeStyle: 'wallCase', lineWidth: 3.5 });
    expect(named(tokenCalls(token()), 'stroke').some((c) => c.strokeStyle === 'gold')).toBe(false);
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
    expect(seen[0]).toBeCloseTo(43.2 * 0.35, 9);
    expect(seen[1]).toBeCloseTo(43.2 * 0.12, 9);
    seen = [];
    const tiny = token();
    drawTokens(watch, tiny, frameOf(tiny, { cellPx: 12 }), PALETTE);
    expect(seen).toEqual([3, 1.5]);
  });

  test('are ringed 3 px wide in the colour of their side, inside a rim that keeps them off the ground', () => {
    for (const side of ['party', 'foe', 'neutral', 'ambient'] as const) {
      for (const cellPx of [16, 40, 120]) {
        const calls = tokenCalls(withSide(side), { cellPx });
        const colour = `side${side[0]?.toUpperCase()}${side.slice(1)}`;
        const ring = named(calls, 'stroke').find((c) => c.strokeStyle === colour);
        expect(ring?.lineWidth, side).toBe(3);
        const r = cellPx / 2 - 3;
        const at = calls.indexOf(ring as Call);
        expect(named(calls.slice(0, at), 'arc').at(-1)?.args[2]).toBeCloseTo(r - 1.5 - 1.5);
        const rim = calls[at + 4] as Call;
        expect(rim).toMatchObject({ name: 'stroke', strokeStyle: 'tokenEdge', lineWidth: 1.5 });
        expect(calls[at + 3]?.args[2]).toBeCloseTo(r - 0.75);
      }
    }
  });

  test('are ringed in the border colour they carry, and the badge still has the colour of their side', () => {
    const calls = tokenCalls(token({ borderColor: '#12ab9f' }));
    const ring = named(calls, 'stroke').find((c) => c.strokeStyle === '#12ab9f');
    expect(ring?.lineWidth).toBe(3);
    expect(named(calls, 'stroke').some((c) => c.strokeStyle === 'sideFoe')).toBe(false);
    const after = calls.findIndex((c) => c.name === 'fillText');
    expect(calls.slice(after).find((c) => c.name === 'fill')?.fillStyle).toBe('sideFoe');
  });

  test('are ringed in the colour of their side when their border colour is none', () => {
    const calls = tokenCalls(token({ borderColor: null }));
    expect(named(calls, 'stroke').some((c) => c.strokeStyle === 'sideFoe')).toBe(true);
  });

  test('carry the initial of their name, in capitals, in the display serif, never above 28 px at 100 %', () => {
    const calls = draw(token());
    const initial = named(calls, 'fillText').find((c) => c.args[0] === 'G');
    expect(initial?.args).toEqual(['G', 60, 60 + 12.5 * 0.08]);
    expect(initial?.fillStyle).toBe('tokenText');
    expect(initial?.font).toBe(`600 16px ${TOKEN_FONT}`);
    expect(named(draw(token({ label: 'ñandú' })), 'fillText').some((c) => c.args[0] === 'Ñ')).toBe(
      true,
    );
    const giant = named(tokenCalls(token({ category: 'gargantuan' }), { cellPx: 32 }), 'fillText');
    expect(giant[0]?.font).toBe(`600 28px ${TOKEN_FONT}`);
  });

  test('show a portrait in the disc instead of the initial, when there is one', () => {
    const image = { portrait: true } as unknown as CanvasImageSource;
    const calls = tokenCalls(token(), {}, false, () => image);
    expect(named(calls, 'fillText')).toHaveLength(0);
    const clip = calls.findIndex((c) => c.name === 'clip');
    expect(calls[clip - 1]?.args).toEqual([60, 60, 12.5, 0, Math.PI * 2]);
    expect(calls[clip + 1]).toMatchObject({
      name: 'drawImage',
      args: [image, 47.5, 47.5, 25, 25],
    });
    expect(calls[clip + 2]?.name).toBe('restore');
  });

  test('wear the illustration of their monster, unless they have a portrait of their own', () => {
    const illustrated = { portrait: 'creature' } as unknown as CanvasImageSource;
    const own = { portrait: 'own' } as unknown as CanvasImageSource;
    const loaded = new Map([
      ['stock:creature:owlbear', illustrated],
      ['asset-1', own],
    ]);
    const owlbear: MapToken = {
      id: 'o',
      x: 0,
      y: 0,
      size: 2,
      category: 'large',
      label: 'Búho',
      kind: 'monster',
      side: 'foe',
      hidden: false,
      monsterId: 'owlbear',
      ownerId: null,
      defaultPortrait: 'creature:owlbear',
    };
    expect(portraitsFrom(loaded)(owlbear)).toBe(illustrated);
    expect(portraitsFrom(loaded)({ ...owlbear, portraitAssetId: 'asset-1' })).toBe(own);
    expect(portraitsFrom(loaded)({ ...owlbear, defaultPortrait: null })).toBeNull();
  });

  test('tell their side apart by shape on a badge at the top right of the ring', () => {
    const marker = (side: TokenSide) => {
      const calls = draw(withSide(side));
      const after = calls.findIndex((c) => c.name === 'fillText' && c.args[0] === 'G');
      return calls.slice(after);
    };
    const x = 60 + DIAGONAL;
    const y = 60 - DIAGONAL;
    const points = (side: TokenSide) =>
      marker(side)
        .filter((c) => c.name === 'moveTo' || c.name === 'lineTo')
        .map((c) => c.args as number[]);
    const close = (got: number[][], want: number[][]) => {
      expect(got).toHaveLength(want.length);
      got.forEach((point, at) => {
        point.forEach((v, k) => {
          expect(v).toBeCloseTo((want[at] as number[])[k] as number, 9);
        });
      });
    };
    close(points('foe'), [
      [x, y - 6.8],
      [x + 6.8, y + 6.8],
      [x - 6.8, y + 6.8],
    ]);
    expect(points('neutral')).toHaveLength(4);
    close(points('ambient'), [
      [x, y - 6.8],
      [x + 6.8, y],
      [x, y + 6.8],
      [x - 6.8, y],
    ]);
    const party = marker('party');
    expect(party.find((c) => c.name === 'fill')?.fillStyle).toBe('sideParty');
    const dot = party.filter((c) => c.name === 'arc').at(-1)?.args as number[];
    close([dot.slice(0, 3)], [[x, y, 6.8]]);
    expect(party.filter((c) => c.name === 'stroke').at(-1)?.strokeStyle).toBe('tokenEdge');
    const small = tokenCalls(token(), { cellPx: 12 });
    const smallAfter = small.findIndex((c) => c.name === 'fillText');
    expect(small.slice(smallAfter).find((c) => c.name === 'moveTo')?.args[1]).toBeCloseTo(
      18 - 3 * Math.SQRT1_2 - 4,
    );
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

  test('a hidden token has a translucent body, and a crossed-out eye on a badge at the bottom right of the ring', () => {
    const calls = draw(token({ hidden: true }));
    expect(body(calls)?.alpha).toBe(0.75);
    expect(named(calls, 'fillText').find((c) => c.args[0] === 'G')?.alpha).toBe(1);
    expect(named(calls, 'stroke').every((c) => c.alpha === 1)).toBe(true);
    const x = 60 + DIAGONAL;
    const y = 60 + DIAGONAL;
    const plate = named(calls, 'fill').at(-1) as Call;
    expect(plate.fillStyle).toBe('chip');
    const disc = named(calls.slice(0, calls.indexOf(plate)), 'arc').at(-1)?.args as number[];
    expect(disc[0]).toBeCloseTo(x);
    expect(disc[1]).toBeCloseTo(y);
    expect(disc[2]).toBeCloseTo(8.8);
    const eye = named(calls, 'quadraticCurveTo').map((c) => c.args as number[]);
    expect(eye).toHaveLength(2);
    expect(eye[0]?.[0]).toBeCloseTo(x);
    expect(eye[0]?.[1]).toBeCloseTo(y - 5.1 * 0.95);
    const ink = named(calls, 'stroke').filter((c) => c.strokeStyle === 'ink');
    expect(ink.map((c) => c.lineWidth)).toEqual([1.25, 1.5]);
    const pupil = arcs(calls).at(-1);
    expect(pupil?.[2]).toBeCloseTo(5.1 * 0.3);
  });

  test('step back while the walls are being drawn, a hidden one further', () => {
    const calls = tokenCalls(token(), {}, true);
    expect(body(calls)?.alpha).toBe(DIM_ALPHA);
    expect(named(calls, 'stroke').every((c) => c.alpha === DIM_ALPHA)).toBe(true);
    expect(body(tokenCalls(token({ hidden: true }), {}, true))?.alpha).toBeCloseTo(
      DIM_ALPHA * 0.75,
    );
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

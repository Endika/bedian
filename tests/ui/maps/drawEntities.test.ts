import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import {
  createZone,
  placeLight,
  placeToken,
} from '../../../src/application/board/editor/EditorCommand';
import type { Selection } from '../../../src/application/board/editor/entities';
import type { GridMap, MapToken, TokenSide, ZoneKind } from '../../../src/domain/board/GridMap';
import { canvasSize, drawMap, type Palette, type View } from '../../../src/ui/maps/drawMap';
import { type Call, recordingContext } from './fakeContext';

const palette: Palette = {
  paper: 'paper',
  grid: 'grid',
  ink: 'ink',
  accent: 'accent',
  difficult: 'difficult',
  water: 'water',
  impassable: 'impassable',
  zoneTrap: 'zoneTrap',
  zoneSecret: 'zoneSecret',
  zoneTrigger: 'zoneTrigger',
  zoneArea: 'zoneArea',
  sideParty: 'sideParty',
  sideFoe: 'sideFoe',
  sideNeutral: 'sideNeutral',
  sideAmbient: 'sideAmbient',
};
const CELL = 40;

function draw(map: GridMap, over: Partial<View> = {}, selection: Selection | null = null) {
  const ctx = recordingContext();
  const size = canvasSize(map, { cellPx: over.cellPx ?? CELL, margin: 10 });
  const view: View = {
    cellPx: CELL,
    margin: 10,
    pixelRatio: 1,
    cursor: null,
    selection,
    scrollX: 0,
    scrollY: 0,
    ...size,
    ...over,
  };
  drawMap(ctx, map, view, palette);
  return ctx.calls;
}

const named = (calls: Call[], name: string) => calls.filter((call) => call.name === name);
const texts = (calls: Call[]) => named(calls, 'fillText').map((call) => call.args[0]);
type Arc = [number, number, number, number, number];
const arcs = (calls: Call[]) => named(calls, 'arc').map((call) => call.args as Arc);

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

/** What was added to the path that one stroke or fill closes: the names of the calls since its beginPath. */
const pathOf = (calls: Call[], at: number): string[] => {
  let start = at;
  while (calls[start]?.name !== 'beginPath') start--;
  return calls.slice(start + 1, at).map((c) => c.name);
};

/** The path behind each stroke with this halo: the paper stroke that comes before the ink one. */
const haloed = (calls: Call[], width: number) =>
  calls
    .map((call, at) => ({ call, at }))
    .filter(
      ({ call }) =>
        call.name === 'stroke' && call.strokeStyle === 'paper' && call.lineWidth === width,
    )
    .map(({ at }) => {
      const later = calls.slice(at + 1).filter((c) => c.name === 'stroke');
      return { path: pathOf(calls, at), ink: later[0] as Call, accent: later[1] as Call, at };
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
    expect(fills.map((c) => c.alpha)).toEqual([0.28]);
    expect(named(calls, 'fillRect').filter((c) => c.alpha === 0.28)).toHaveLength(0);
  });

  test('each kind has its own colour', () => {
    const colours = (['trap', 'secret', 'trigger', 'area'] as const).map(
      (kind) => named(draw(zoneMap(kind)), 'fill').find((c) => c.alpha === 0.28)?.fillStyle,
    );
    expect(colours).toEqual(['zoneTrap', 'zoneSecret', 'zoneTrigger', 'zoneArea']);
  });

  test('each kind has its own mark, one path per zone, in ink over a halo of paper', () => {
    const marks = (kind: ZoneKind, cells: number[]) => haloed(draw(zoneMap(kind, cells)), 3.5);
    for (const kind of ['trap', 'secret', 'trigger'] as const) {
      const [one, ...rest] = marks(kind, [9, 10, 17]);
      expect(rest, kind).toHaveLength(0);
      expect(one?.ink.strokeStyle, kind).toBe('ink');
      expect(one?.ink.lineWidth, kind).toBe(1.5);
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
    const bars = named(draw(zoneMap('trigger', [0])), 'moveTo')
      .filter((c) => c.args[1] === 0 && (c.args[0] === 40 * 0.33 || c.args[0] === 40 * 0.66))
      .map((c) => c.args);
    expect(bars).toEqual([
      [40 * 0.33, 0],
      [40 * 0.66, 0],
    ]);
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

  test('the outline is dashed ink over a solid halo, and solid with an accent line when selected', () => {
    const plain = haloed(draw(zoneMap('trap', [9])), 4.5)[0] as { ink: Call };
    expect(plain.ink.strokeStyle).toBe('ink');
    expect(plain.ink.lineWidth).toBe(2);
    expect(plain.ink.dash).toEqual([5, 3]);
    const picked = draw(zoneMap('trap', [9]), {}, { type: 'zone', id: 'z' });
    const halo = haloed(picked, 7)[0] as { ink: Call; accent: Call };
    expect(halo.ink.lineWidth).toBe(4.5);
    expect(halo.ink.dash).toEqual([]);
    expect([halo.accent.strokeStyle, halo.accent.lineWidth, halo.accent.dash]).toEqual([
      'accent',
      2,
      [],
    ]);
    expect(haloed(picked, 4.5)).toHaveLength(0);
    for (const other of [
      { type: 'zone', id: 'nope' },
      { type: 'token', id: 'z' },
    ] as const) {
      expect(haloed(draw(zoneMap('trap', [9]), {}, other), 7)).toHaveLength(0);
    }
  });

  test('are labelled with a letter and the name on their first cell, with a halo', () => {
    const calls = draw(zoneMap('secret', [17, 9], 'Archivo'), { cellPx: 80 });
    expect(texts(calls)).toEqual(['S Archivo']);
    const fill = named(calls, 'fillText')[0] as Call;
    expect(fill.args).toEqual(['S Archivo', 80 + 3, 80 + 3]);
    expect(fill.fillStyle).toBe('ink');
    const halo = named(calls, 'strokeText')[0] as Call;
    expect(halo.args).toEqual(fill.args);
    expect(halo.strokeStyle).toBe('paper');
    expect(halo.lineWidth).toBe(3);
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
      'T Trampa de d…',
    ]);
    expect(texts(draw(zoneMap('trap', [9, 10, 11, 12, 13], long), { cellPx: 40 }))[0]).toBe(
      'T Trampa de dardos enve…',
    );
    expect(texts(draw(zoneMap('trap', [9, 10, 11, 12, 13, 14], long), { cellPx: 40 }))).toEqual([
      'T Trampa de dardos envenenados',
    ]);
  });

  test('the label font grows with the cell between 10 and 13 px', () => {
    const font = (cellPx: number) =>
      (named(draw(zoneMap('trap'), { cellPx }), 'fillText')[0] as Call).font;
    expect(font(16)).toBe('700 10px sans-serif');
    expect(font(36)).toBe('700 12px sans-serif');
    expect(font(72)).toBe('700 13px sans-serif');
  });

  test('the label goes to the first cell nothing else stands on', () => {
    const lit = light({ x: 1, y: 1 });
    const map = createZone(token({ x: 2, y: 1 }, lit), {
      id: 'z',
      kind: 'trap',
      name: 'Dardos',
      cells: [9, 10, 11, 12],
    });
    const at = (calls: Call[]) =>
      (
        named(calls, 'fillText').find(
          (c) => c.args[0] === 'T Dardos' || c.args[0] === 'T Dardos' || c.args[0] === 'T',
        ) as Call
      ).args;
    expect(at(draw(map, { cellPx: 40 }))).toEqual(['T Dardos', 3 * 40 + 3, 40 + 3]);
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
      [43, 43],
      [123, 43],
    ]);
  });

  test('a label over a cell another label spills onto is not drawn there', () => {
    const map = createZone(zoneMap('trap', [9, 10, 11], 'Trampa de dardos'), {
      id: 'y',
      kind: 'area',
      name: 'Sala',
      cells: [10, 11],
    });
    const spots = named(draw(map, { cellPx: 40 }), 'fillText').map((c) => c.args[0]);
    expect(spots).toEqual(['T Trampa de d…']);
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
    expect(named(near, 'rect')).toHaveLength(1);
    expect(texts(near)).toEqual(['T']);
    const far = draw(map, { scrollX: 300, scrollY: 200, width: 100, height: 100 });
    expect(named(far, 'rect')).toHaveLength(1);
    expect(texts(far)).toEqual([]);
  });

  test('cells above and below the view are skipped without being visited', () => {
    const map = zoneMap('area', [0, 8, 16, 24, 32, 40]);
    const rects = named(draw(map, { scrollY: 60, width: 400, height: 80 }), 'rect');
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

describe('lights', () => {
  test('show a dashed ring at the dim limit and a solid one at the bright limit, from the cell centre', () => {
    const calls = draw(light());
    const rings = arcs(calls).filter((a) => a[2] === 40 * 6 || a[2] === 40 * 2);
    expect(rings).toEqual([
      [100, 60, 240, 0, Math.PI * 2],
      [100, 60, 240, 0, Math.PI * 2],
      [100, 60, 80, 0, Math.PI * 2],
    ]);
  });

  test('the outer ring is dashed and the inner one solid', () => {
    const strokes = named(draw(light()), 'stroke').filter(
      (c) => c.lineWidth === 1.5 && c.strokeStyle === 'ink',
    );
    expect(strokes.map((c) => c.dash)).toEqual([[5, 3], []]);
  });

  test('tint the whole reach in the light colour at a low alpha', () => {
    const calls = draw(light());
    const fill = named(calls, 'fill').find((c) => c.alpha === 0.16);
    expect(fill?.fillStyle).toBe('#ffcc66');
    expect(named(calls, 'fill').filter((c) => c.alpha === 0.16)).toHaveLength(1);
  });

  test('a radius of 0 draws no ring for it', () => {
    const noBright = arcs(draw(light({ brightFeet: 0 }))).filter((a) => a[2] > 20);
    expect(noBright.map((a) => a[2])).toEqual([160, 160]);
    const noDim = arcs(draw(light({ dimFeet: 0 }))).filter((a) => a[2] > 20);
    expect(noDim.map((a) => a[2])).toEqual([80, 80]);
    expect(
      named(draw(light({ dimFeet: 0 })), 'stroke').filter(
        (c) => c.dash.length === 2 && c.strokeStyle === 'ink',
      ),
    ).toHaveLength(0);
  });

  test('the radius in cells is the feet over the cell size in feet', () => {
    const rings = arcs(draw(light({ brightFeet: 5, dimFeet: 5 }))).filter((a) => a[2] > 20);
    expect(rings.map((a) => a[2])).toEqual([80, 80, 40]);
    expect(
      arcs(draw(light({ brightFeet: 5, dimFeet: 5 }), { cellPx: 20 }))
        .filter((a) => a[2] > 10)
        .map((a) => a[2]),
    ).toEqual([40, 40, 20]);
  });

  test('have a glyph: a disc of their colour with eight rays', () => {
    const calls = draw(light());
    const disc = arcs(calls).find((a) => a[2] === 40 * 0.16);
    expect(disc).toEqual([100, 60, 6.4, 0, Math.PI * 2]);
    const filled = named(calls, 'fill').find((c) => c.fillStyle === '#ffcc66' && c.alpha === 1);
    expect(filled).toBeDefined();
    const rays = named(calls, 'moveTo').filter((c) => c.lineWidth === 2 && c.strokeStyle === 'ink');
    expect(rays).toHaveLength(8);
  });

  test('a selected light has an accent ring around its glyph', () => {
    const calls = draw(light(), {}, { type: 'light', id: 'l0' });
    const ring = named(calls, 'stroke').filter(
      (c) => c.strokeStyle === 'accent' && c.lineWidth === 3,
    );
    expect(ring).toHaveLength(1);
    expect(arcs(calls).some((a) => a[2] === 40 * 0.42)).toBe(true);
    expect(arcs(draw(light())).some((a) => a[2] === 40 * 0.42)).toBe(false);
    expect(
      arcs(draw(light(), {}, { type: 'light', id: 'l3' })).some((a) => a[2] === 40 * 0.42),
    ).toBe(false);
    expect(arcs(draw(light(), {}, { type: 'zone', id: '0' })).some((a) => a[2] === 40 * 0.42)).toBe(
      false,
    );
  });

  test('a light out of view still shows its glyph only when its cell is in view, and its reach when it touches the view', () => {
    const map = light({ x: 7, y: 5, brightFeet: 5, dimFeet: 5 });
    const corner = draw(map, { scrollX: 0, scrollY: 0, width: 100, height: 100 });
    expect(arcs(corner)).toHaveLength(0);
    const near = draw(map, { scrollX: 0, scrollY: 0, width: 330, height: 250 });
    expect(arcs(near).filter((a) => a[2] === 80)).toHaveLength(2);
    expect(
      arcs(draw(map, { scrollX: 200, scrollY: 150, width: 100, height: 100 })).length,
    ).toBeGreaterThan(0);
  });

  test('the reach is drawn when it overlaps the view on each side', () => {
    const map = light({ x: 4, y: 3, brightFeet: 0, dimFeet: 5 });
    const rings = (over: Partial<View>) => arcs(draw(map, over)).filter((a) => a[2] === 40).length;
    expect(rings({ width: 400, height: 300 })).toBe(2);
    expect(rings({ scrollX: 250, width: 100, height: 300 })).toBe(0);
    expect(rings({ scrollX: 100, width: 100, height: 300 })).toBe(2);
    expect(rings({ scrollY: 250, width: 400, height: 100 })).toBe(0);
    expect(rings({ scrollY: 100, width: 400, height: 100 })).toBe(2);
    expect(rings({ scrollX: 0, width: 130, height: 300 })).toBe(0);
    expect(rings({ scrollX: 0, width: 160, height: 300 })).toBe(2);
    expect(rings({ scrollX: 0, scrollY: 0, width: 400, height: 90 })).toBe(0);
    expect(rings({ scrollX: 0, scrollY: 0, width: 400, height: 130 })).toBe(2);
  });
});

describe('a carried light', () => {
  test('is drawn on the cell of its token, glyph and reach', () => {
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
    const glyph = arcs(calls).find((a) => a[2] === 40 * 0.16);
    expect(glyph?.slice(0, 2)).toEqual([3 * 40 + 20, 2 * 40 + 20]);
    expect(
      arcs(calls)
        .filter((a) => a[2] === 80)
        .map((a) => a.slice(0, 2)),
    ).toEqual([
      [140, 100],
      [140, 100],
    ]);
  });
});

describe('tokens', () => {
  const body = (calls: Call[], radius: number) => arcs(calls).find((a) => a[2] === radius);

  test('are discs the size of their space, centred on it', () => {
    expect(body(draw(token()), 17)).toEqual([60, 60, 17, 0, Math.PI * 2]);
    expect(body(draw(token({ category: 'tiny' })), 17)).toEqual([60, 60, 17, 0, Math.PI * 2]);
    expect(body(draw(token({ category: 'large' })), 37)).toEqual([80, 80, 37, 0, Math.PI * 2]);
    expect(body(draw(token({ category: 'huge' })), 57)).toEqual([100, 100, 57, 0, Math.PI * 2]);
    expect(body(draw(token({ category: 'gargantuan' })), 77)).toEqual([
      120,
      120,
      77,
      0,
      Math.PI * 2,
    ]);
  });

  test('are filled with the colour of their side and edged in ink', () => {
    for (const side of ['foe', 'neutral', 'ambient'] as const) {
      const calls = draw(token({ side }));
      const fill = named(calls, 'fill').find(
        (c) => c.fillStyle === `side${side[0]?.toUpperCase()}${side.slice(1)}`,
      );
      expect(fill, side).toBeDefined();
    }
    const party = placeToken(base, {
      id: 't',
      x: 1,
      y: 1,
      category: 'medium',
      label: 'Aldara',
      kind: 'monster',
      side: 'foe',
      hidden: false,
      monsterId: null,
    });
    expect(
      named(
        draw({
          ...party,
          tokens: [{ ...(party.tokens[0] as MapToken), side: 'party' as TokenSide }],
        }),
        'fill',
      ).some((c) => c.fillStyle === 'sideParty'),
    ).toBe(true);
    const edge = named(draw(token()), 'stroke').find(
      (c) => c.lineWidth === 2 && c.strokeStyle === 'ink' && c.alpha === 1,
    );
    expect(edge).toBeDefined();
  });

  test('carry the initial of their name, in capitals, in the paper colour', () => {
    const calls = draw(token());
    const initial = named(calls, 'fillText').find((c) => c.args[0] === 'G');
    expect(initial?.args).toEqual(['G', 60, 60]);
    expect(initial?.fillStyle).toBe('paper');
    expect(initial?.font).toBe('700 19px sans-serif');
    expect(named(draw(token({ label: 'ñandú' })), 'fillText').some((c) => c.args[0] === 'Ñ')).toBe(
      true,
    );
    expect(
      named(draw(token({ category: 'gargantuan' })), 'fillText').find((c) => c.args[0] === 'G')
        ?.font,
    ).toBe('700 28px sans-serif');
  });

  test('tell their side apart by shape: disc, triangle, square, diamond', () => {
    const shape = (side: TokenSide) => {
      const map = token();
      const calls = draw({ ...map, tokens: [{ ...(map.tokens[0] as MapToken), side }] });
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

  test('the neutral and ambient markers differ by their points', () => {
    const points = (side: TokenSide) => {
      const map = token();
      const calls = draw({ ...map, tokens: [{ ...(map.tokens[0] as MapToken), side }] });
      const after = calls.findIndex((c) => c.name === 'fillText' && c.args[0] === 'G');
      return calls
        .slice(after)
        .filter((c) => c.name === 'moveTo' || c.name === 'lineTo')
        .map((c) => c.args);
    };
    expect(points('neutral')).not.toEqual(points('ambient'));
    expect(points('foe')).not.toEqual(points('neutral'));
  });

  test('an ambient token has a dashed edge; the others are solid', () => {
    const edge = (side: TokenSide) => {
      const map = token();
      const calls = draw({ ...map, tokens: [{ ...(map.tokens[0] as MapToken), side }] });
      return named(calls, 'stroke').find((c) => c.lineWidth === 2 && c.strokeStyle === 'ink')?.dash;
    };
    expect(edge('ambient')).toEqual([5, 3]);
    expect(edge('foe')).toEqual([]);
    expect(edge('neutral')).toEqual([]);
  });

  test('a visible token is opaque and carries no eye', () => {
    const calls = draw(token());
    expect(named(calls, 'fill').every((c) => c.alpha === 1)).toBe(true);
    expect(named(calls, 'quadraticCurveTo')).toHaveLength(0);
  });

  test('a hidden token has a translucent fill and everything else opaque, and is crossed out with an eye', () => {
    const calls = draw(token({ hidden: true }));
    const bodyFill = named(calls, 'fill').find((c) => c.fillStyle === 'sideFoe');
    expect(bodyFill?.alpha).toBe(0.75);
    expect(named(calls, 'fillText').find((c) => c.args[0] === 'G')?.alpha).toBe(1);
    const edge = named(calls, 'stroke').find((c) => c.lineWidth === 2 && c.strokeStyle === 'ink');
    expect(edge?.alpha).toBe(1);
    const marker = named(calls, 'fill').find((c) => c.fillStyle === 'paper');
    expect(marker?.alpha).toBe(1);
    expect(named(calls, 'quadraticCurveTo')).toHaveLength(4);
    const eye = named(calls, 'quadraticCurveTo').map((c) => c.alpha);
    expect(eye.every((a) => a === 1)).toBe(true);
    const slash = named(calls, 'lineTo').filter(
      (c) => c.strokeStyle === 'ink' && c.lineWidth === 2,
    ).length;
    expect(slash).toBeGreaterThanOrEqual(1);
    expect(
      named(calls, 'stroke').some((c) => c.strokeStyle === 'paper' && c.lineWidth === 4.5),
    ).toBe(true);
  });

  test('a selected token has a double frame', () => {
    const calls = draw(token(), {}, { type: 'token', id: 't' });
    const frames = named(calls, 'strokeRect').filter(
      (c) => c.strokeStyle === 'accent' || (c.strokeStyle === 'paper' && c.lineWidth === 1.5),
    );
    expect(frames.map((c) => c.args)).toEqual([
      [41, 41, 38, 38],
      [44, 44, 32, 32],
    ]);
    expect(frames[0]?.strokeStyle).toBe('accent');
    expect(frames[0]?.lineWidth).toBe(3);
    expect(named(draw(token(), {}, { type: 'token', id: 'x' }), 'strokeRect')).toHaveLength(0);
    expect(named(draw(token(), {}, { type: 'zone', id: 't' }), 'strokeRect')).toHaveLength(0);
  });

  test('a large token that sticks into the view from outside is drawn, one wholly outside is not', () => {
    const map = token({ category: 'large', x: 4, y: 2 });
    const inView = (over: Partial<View>) => arcs(draw(map, over)).some((a) => a[2] === 37);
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

describe('the order of the layers', () => {
  test('zones under the grid, tokens over the edges, the cursor last', () => {
    const map = token({}, light());
    const withZone = createZone(map, { id: 'z', kind: 'area', name: 'S', cells: [9] });
    const calls = draw(withZone, { cursor: { x: 0, y: 0 } });
    const index = (match: (c: Call) => boolean) => calls.findIndex(match);
    const zone = index((c) => c.name === 'fill' && c.alpha === 0.28);
    const grid = index((c) => c.name === 'stroke' && c.strokeStyle === 'grid');
    const tokenBody = index((c) => c.name === 'fill' && c.fillStyle === 'sideFoe');
    const cursor = index((c) => c.name === 'strokeRect' && c.strokeStyle === 'accent');
    expect(zone).toBeGreaterThan(-1);
    expect(zone).toBeLessThan(grid);
    expect(grid).toBeLessThan(tokenBody);
    expect(tokenBody).toBeLessThan(cursor);
  });
});

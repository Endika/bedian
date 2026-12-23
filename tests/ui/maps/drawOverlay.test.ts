import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { placeLight } from '../../../src/application/board/editor/commands/lights';
import { placeToken } from '../../../src/application/board/editor/commands/tokens';
import { createZone } from '../../../src/application/board/editor/commands/zones';
import type { ToolId } from '../../../src/application/board/editor/tools';
import { horizontalIndex, verticalIndex } from '../../../src/domain/board/edges';
import type { GridMap, MapToken, Zone } from '../../../src/domain/board/GridMap';
import type { Frame } from '../../../src/ui/maps/drawContext';
import { drawOverlay, type Overlay, PREVIEW_STYLE } from '../../../src/ui/maps/drawOverlay';
import { labelSpots } from '../../../src/ui/maps/drawZones';
import { placed, withProps } from '../../domain/board/propFixtures';
import { type Call, PALETTE, recordingContext } from './fakeContext';

const map = createZone(
  placeLight(
    placeToken(blankMap(8, 6), {
      id: 't',
      x: 1,
      y: 1,
      category: 'large',
      label: 'Ogro',
      kind: 'monster',
      side: 'foe',
      hidden: false,
      monsterId: null,
    }),
    { id: 'l', x: 5, y: 4, brightFeet: 10, dimFeet: 10, color: '#ffcc66', flicker: 'none' },
  ),
  { id: 'z', kind: 'trap', name: 'Dardos', cells: [12, 13, 21] },
);

const frame: Frame = {
  cellPx: 40,
  pixelRatio: 1,
  x: 0,
  y: 0,
  width: 320,
  height: 240,
  range: { column0: 0, column1: 8, row0: 0, row1: 6 },
};

function draw(over: Partial<Overlay>, on: GridMap = map) {
  const ctx = recordingContext();
  drawOverlay(ctx, on, frame, PALETTE, {
    selection: null,
    cursor: null,
    tool: 'select',
    hover: null,
    run: [],
    zone: null,
    ...over,
  });
  return ctx.calls;
}

const named = (calls: Call[], name: string) => calls.filter((c) => c.name === name);
const H = (x: number, y: number) =>
  ({ axis: 'horizontal', index: horizontalIndex(8, x, y) }) as const;
const V = (x: number, y: number) => ({ axis: 'vertical', index: verticalIndex(8, x, y) }) as const;

describe('nothing to show', () => {
  test('draws nothing', () => {
    expect(draw({})).toEqual([]);
  });
});

describe('the selection', () => {
  test('a token is framed in gold over a dark halo, with a handle at each corner', () => {
    const calls = draw({ selection: { type: 'token', id: 't' } });
    const frames = named(calls, 'strokeRect').slice(0, 2);
    expect(frames.map((c) => [c.args, c.strokeStyle, c.lineWidth])).toEqual([
      [[40, 40, 80, 80], 'wallCase', 4.5],
      [[40, 40, 80, 80], 'gold', 2],
    ]);
    const handles = named(calls, 'fillRect');
    expect(handles.map((c) => c.args)).toEqual([
      [36.5, 36.5, 7, 7],
      [36.5, 116.5, 7, 7],
      [116.5, 36.5, 7, 7],
      [116.5, 116.5, 7, 7],
    ]);
    expect(handles.every((c) => c.fillStyle === 'gold')).toBe(true);
    const edges = named(calls, 'strokeRect').slice(2);
    expect(edges).toHaveLength(4);
    expect(edges.every((c) => c.strokeStyle === 'tokenEdge' && c.lineWidth === 1.5)).toBe(true);
  });

  test('a light is framed inside its cell', () => {
    const calls = draw({ selection: { type: 'light', id: 'l' } });
    expect(named(calls, 'strokeRect')[1]?.args).toEqual([203.2, 163.2, 33.6, 33.6]);
  });

  test('a zone has its outline in gold over a halo, and handles on the corners of its box', () => {
    const calls = draw({ selection: { type: 'zone', id: 'z' } });
    const strokes = named(calls, 'stroke');
    expect(strokes.slice(0, 2).map((c) => [c.strokeStyle, c.lineWidth])).toEqual([
      ['wallCase', 6],
      ['gold', 3],
    ]);
    const handles = named(calls, 'fillRect');
    expect(named(calls.slice(0, calls.indexOf(handles[0] as Call)), 'moveTo')).toHaveLength(8);
    expect(handles.map((c) => c.args)).toEqual([
      [156.5, 36.5, 7, 7],
      [156.5, 116.5, 7, 7],
      [236.5, 36.5, 7, 7],
      [236.5, 116.5, 7, 7],
    ]);
  });
});

describe('the whole name of a zone', () => {
  const names = (calls: Call[]) => named(calls, 'fillText').map((c) => c.args[0]);

  test('shows for the zone under the pointer and for the zone picked', () => {
    expect(names(draw({ zone: 'z' }))).toEqual(['Dardos']);
    expect(names(draw({ selection: { type: 'zone', id: 'z' } }))).toEqual(['Dardos']);
    expect(names(draw({ selection: { type: 'token', id: 't' } }))).toEqual([]);
    expect(names(draw({}))).toEqual([]);
    expect(names(draw({ zone: 'gone' }))).toEqual([]);
  });

  test('sits on its label, or on the first cell when the zone has no room for one', () => {
    const at = (calls: Call[]) =>
      named(calls, 'quadraticCurveTo')
        .slice(-1)
        .map((c) => c.args.slice(0, 2));
    const spot = labelSpots(map).get('z') as { x: number; y: number };
    expect(at(draw({ zone: 'z' }))).toEqual([[spot.x * 40 + 3, spot.y * 40 + 3]]);
    const crowded = {
      ...map,
      zones: [
        { ...(map.zones[0] as Zone), id: 'q', kind: 'area' as const, name: 'Sala', cells: [9] },
      ],
      tokens: [{ ...(map.tokens[0] as MapToken), x: 1, y: 1 }],
    };
    expect(names(draw({ zone: 'q' }, crowded))).toEqual(['Sala']);
    expect(at(draw({ zone: 'q' }, crowded))).toEqual([[43, 43]]);
  });
});

describe('the cursor', () => {
  test('is two rings, accent outside and paper inside, drawn last', () => {
    const calls = draw({ cursor: { x: 2, y: 1 }, selection: { type: 'token', id: 't' } });
    const rings = named(calls, 'strokeRect').slice(-2);
    expect(rings[0]).toMatchObject({ args: [82, 42, 36, 36], strokeStyle: 'accent', lineWidth: 3 });
    expect(rings[1]).toMatchObject({ args: [85, 45, 30, 30], strokeStyle: 'paper', lineWidth: 2 });
    expect(calls.at(-1)).toBe(rings[1]);
  });
});

describe('the edge under the pointer', () => {
  test('with a wall tool, is a translucent band in its colour with a node at each end', () => {
    const calls = draw({ tool: 'wall', hover: H(2, 3) });
    expect(named(calls, 'moveTo')[0]?.args).toEqual([80, 120]);
    expect(named(calls, 'lineTo')[0]?.args).toEqual([120, 120]);
    expect(named(calls, 'stroke')[0]).toMatchObject({
      strokeStyle: 'previewWall',
      alpha: 0.45,
      lineWidth: 4.4 + 8,
    });
    const nodes = named(calls, 'arc');
    expect(nodes.map((c) => c.args.slice(0, 3))).toEqual([
      [80, 120, 3.2],
      [120, 120, 3.2],
    ]);
    expect(named(calls, 'fill').every((c) => c.fillStyle === 'previewWall' && c.alpha === 1)).toBe(
      true,
    );
    expect(named(calls, 'stroke')[1]).toMatchObject({ strokeStyle: 'tokenEdge', lineWidth: 2 });
  });

  test('takes the colour of each tool, and nodes never shrink below 3 px', () => {
    const colour = (tool: ToolId) =>
      named(draw({ tool, hover: V(1, 1) }), 'stroke')[0]?.strokeStyle;
    expect(['door', 'window', 'secretDoor', 'eraser'].map((t) => colour(t as ToolId))).toEqual([
      'previewDoor',
      'previewWindow',
      'previewSecret',
      'previewEraser',
    ]);
    const ctx = recordingContext();
    drawOverlay(ctx, map, { ...frame, cellPx: 20 }, PALETTE, {
      selection: null,
      cursor: null,
      tool: 'wall',
      zone: null,
      hover: V(1, 1),
      run: [],
    });
    expect(named(ctx.calls, 'arc')[0]?.args.slice(0, 3)).toEqual([20, 20, 3]);
  });

  test('other tools show no edge', () => {
    expect(draw({ tool: 'terrain', hover: H(2, 3) })).toEqual([]);
    expect(draw({ tool: 'select', run: [H(2, 3)] })).toEqual([]);
  });
});

describe('a run being drawn', () => {
  test('is cased, in the colour and dash of its tool, with a node at each end', () => {
    const calls = draw({ tool: 'door', run: [H(1, 2), H(2, 2)], hover: H(5, 5) });
    expect(
      named(calls, 'moveTo')
        .slice(0, 2)
        .map((c) => c.args),
    ).toEqual([
      [40, 80],
      [80, 80],
    ]);
    const [casing, core] = named(calls, 'stroke');
    expect(casing).toMatchObject({ strokeStyle: 'wallCase', lineWidth: 4.4 + 5, dash: [] });
    expect(core).toMatchObject({ strokeStyle: 'previewDoor', lineWidth: 4.4 + 1, dash: [14, 6] });
    const nodes = named(calls, 'arc').map((c) => c.args.slice(0, 3));
    expect(nodes).toEqual([
      [40, 80, 4.4],
      [120, 80, 4.4],
    ]);
    expect(named(calls, 'fill').every((c) => c.fillStyle === 'previewDoor')).toBe(true);
    expect(named(calls, 'stroke').at(-1)?.dash).toEqual([]);
  });

  test('every tool has its own dash', () => {
    const dashes = Object.values(PREVIEW_STYLE).map((style) => JSON.stringify(style.dash));
    expect(new Set(dashes).size).toBe(5);
    expect(PREVIEW_STYLE.wall.dash).toEqual([]);
    const dash = (tool: ToolId) => named(draw({ tool, run: [H(1, 2)] }), 'stroke')[1]?.dash;
    expect(dash('window')).toEqual([2, 5]);
    expect(dash('secretDoor')).toEqual([10, 4, 2, 4]);
    expect(dash('eraser')).toEqual([5, 5]);
  });

  test('nodes never shrink below 4 px', () => {
    const ctx = recordingContext();
    drawOverlay(ctx, map, { ...frame, cellPx: 20 }, PALETTE, {
      selection: null,
      cursor: null,
      tool: 'wall',
      zone: null,
      hover: null,
      run: [H(1, 1)],
    });
    expect(named(ctx.calls, 'arc')[0]?.args[2]).toBe(4);
  });
});

describe('props', () => {
  const furnished = withProps(blankMap(8, 6), [placed('sarcophagus', 2, 1, 90, 'p')]);

  test('a selected prop is framed over the cells it covers, turned', () => {
    const calls = draw({ selection: { type: 'prop', id: 'p' } }, furnished);
    const frames = named(calls, 'strokeRect').slice(0, 2);
    expect(frames.map((c) => [c.args, c.strokeStyle])).toEqual([
      [[80, 40, 80, 40], 'wallCase'],
      [[80, 40, 80, 40], 'gold'],
    ]);
    expect(named(calls, 'fillRect')).toHaveLength(4);
  });

  test('the prop in hand shows as a translucent patch with an outline over the cells it would take', () => {
    const calls = draw({ ghost: { box: { x: 1, y: 2, width: 2, height: 1 }, fits: true } });
    expect(named(calls, 'fillRect').map((c) => [c.args, c.fillStyle, c.alpha])).toEqual([
      [[40, 80, 80, 40], 'accent', 0.28],
    ]);
    expect(named(calls, 'strokeRect').map((c) => [c.args, c.strokeStyle, c.dash])).toEqual([
      [[40, 80, 80, 40], 'accent', []],
    ]);
  });

  test('a prop that does not fit is dashed in the colour of the traps', () => {
    const calls = draw({ ghost: { box: { x: 7, y: 5, width: 1, height: 2 }, fits: false } });
    expect(named(calls, 'fillRect').map((c) => c.fillStyle)).toEqual(['zoneTrap']);
    expect(named(calls, 'strokeRect').map((c) => [c.strokeStyle, c.dash])).toEqual([
      ['zoneTrap', [6, 4]],
    ]);
  });
});

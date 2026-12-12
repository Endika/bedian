import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { paintEdge, paintTerrain } from '../../../src/application/board/editor/EditorCommand';
import type { Edge, GridMap } from '../../../src/domain/board/GridMap';
import {
  backingRatio,
  canvasSize,
  drawMap,
  MAX_BACKING_PIXELS,
  type Palette,
  type View,
} from '../../../src/ui/maps/drawMap';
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
const view = {
  cellPx: 40,
  margin: 10,
  pixelRatio: 2,
  cursor: null,
  selection: null,
  scrollX: 0,
  scrollY: 0,
};

function draw(
  map: GridMap,
  cursor: { x: number; y: number } | null = null,
  over: Partial<View> = {},
) {
  const ctx = recordingContext();
  const size = canvasSize(map, { cellPx: over.cellPx ?? view.cellPx, margin: view.margin });
  drawMap(ctx, map, { ...view, ...size, cursor, ...over }, palette);
  return ctx.calls;
}

const strokes = (calls: Call[]) => calls.filter((call) => call.name === 'stroke');
const withInk = (calls: Call[]) => strokes(calls).filter((call) => call.strokeStyle === 'ink');
const edgeCalls = (edge: Edge) =>
  draw(paintEdge(blankMap(5, 5), { axis: 'horizontal', index: 7 }, edge)).filter(
    (call) => call.strokeStyle === 'ink' || call.fillStyle === 'ink',
  );
const lines = (calls: Call[]) =>
  calls.filter((c) => c.name === 'moveTo' || c.name === 'lineTo').map((c) => c.args);

describe('canvasSize', () => {
  test('is the map plus a margin on each side', () => {
    expect(canvasSize(blankMap(6, 4), { cellPx: 40, margin: 10 })).toEqual({
      width: 260,
      height: 180,
    });
  });
});

describe('drawMap', () => {
  test('scales for the pixel ratio, clears and fills the paper, then restores', () => {
    const calls = draw(blankMap(6, 4));
    expect(calls[0]?.name).toBe('save');
    expect(calls[1]).toMatchObject({ name: 'scale', args: [2, 2] });
    expect(calls.find((c) => c.name === 'clearRect')?.args).toEqual([0, 0, 260, 180]);
    const paper = calls.find((c) => c.name === 'fillRect');
    expect(paper).toMatchObject({ args: [0, 0, 260, 180], fillStyle: 'paper' });
    expect(calls.find((c) => c.name === 'translate')?.args).toEqual([10, 10]);
    expect(calls.at(-1)?.name).toBe('restore');
  });

  test('draws one grid line per column and row border, nothing else on a blank map', () => {
    const calls = draw(blankMap(6, 4));
    const grid = strokes(calls);
    expect(grid).toHaveLength(7 + 5);
    expect(grid.every((c) => c.strokeStyle === 'grid' && c.lineWidth === 1)).toBe(true);
    expect(calls.filter((c) => c.name === 'fillRect')).toHaveLength(1);
    expect(lines(calls)[0]).toEqual([0, 0]);
    expect(lines(calls)[1]).toEqual([0, 160]);
    expect(lines(calls).at(-1)).toEqual([240, 160]);
  });

  test('a wall is one thick solid line along its edge', () => {
    const calls = edgeCalls({ kind: 'wall' });
    const [stroke] = withInk(calls);
    expect(withInk(calls)).toHaveLength(1);
    expect(stroke).toMatchObject({ lineWidth: 4, dash: [] });
    expect(lines(calls)).toEqual([
      [80, 40],
      [120, 40],
    ]);
  });

  test('a vertical wall runs down', () => {
    const map = paintEdge(blankMap(5, 5), { axis: 'vertical', index: 8 }, { kind: 'wall' });
    const ink = draw(map).filter((c) => c.name === 'stroke' && c.strokeStyle === 'ink');
    expect(ink).toHaveLength(1);
    const moves = lines(draw(map)).slice(-2);
    expect(moves).toEqual([
      [80, 40],
      [80, 80],
    ]);
  });

  test('a window is two thick stubs with a thin line in the gap', () => {
    const strokesInk = withInk(edgeCalls({ kind: 'window' }));
    expect(strokesInk.map((c) => c.lineWidth)).toEqual([4, 4, 1.5]);
    expect(strokesInk.every((c) => c.dash.length === 0)).toBe(true);
  });

  test('a closed door is a crossed leaf, a locked one a solid leaf, an open one a swung leaf', () => {
    const closed = edgeCalls({ kind: 'door', state: 'closed' });
    expect(closed.filter((c) => c.name === 'strokeRect')[0]?.args).toEqual([88, 35.2, 24, 9.6]);
    expect(withInk(closed).map((c) => c.lineWidth)).toEqual([4, 4, 2]);
    expect(closed.filter((c) => c.name === 'fillRect' && c.fillStyle === 'ink')).toHaveLength(0);

    const locked = edgeCalls({ kind: 'door', state: 'locked' });
    expect(locked.filter((c) => c.name === 'strokeRect')[0]?.args).toEqual([88, 35.2, 24, 9.6]);
    expect(locked.filter((c) => c.name === 'fillRect' && c.fillStyle === 'ink')[0]?.args).toEqual([
      88, 35.2, 24, 9.6,
    ]);
    expect(withInk(locked).map((c) => c.lineWidth)).toEqual([4, 4]);

    const open = edgeCalls({ kind: 'door', state: 'open' });
    expect(open.filter((c) => c.name === 'strokeRect')).toHaveLength(0);
    expect(open.filter((c) => c.name === 'fillRect' && c.fillStyle === 'ink')).toHaveLength(0);
    expect(withInk(open).map((c) => c.lineWidth)).toEqual([4, 4, 3]);
    expect(lines(open).slice(-2)).toEqual([
      [88, 40],
      [88, 16],
    ]);
  });

  test('an open door on a vertical edge swings to the left; the others keep an upright leaf', () => {
    const open = paintEdge(
      blankMap(5, 5),
      { axis: 'vertical', index: 8 },
      { kind: 'door', state: 'open' },
    );
    expect(lines(draw(open)).slice(-2)).toEqual([
      [80, 48],
      [56, 48],
    ]);
    const closed = paintEdge(
      blankMap(5, 5),
      { axis: 'vertical', index: 8 },
      { kind: 'door', state: 'closed' },
    );
    expect(draw(closed).find((c) => c.name === 'strokeRect' && c.args[2] !== 36)?.args).toEqual([
      75.2, 48, 9.6, 24,
    ]);
  });

  test('the door leaf keeps a minimum thickness at small zoom', () => {
    const map = paintEdge(
      blankMap(5, 5),
      { axis: 'horizontal', index: 7 },
      { kind: 'door', state: 'closed' },
    );
    const rect = draw(map, null, { cellPx: 12 }).find((c) => c.name === 'strokeRect');
    expect(rect?.args.slice(0, 2)).toEqual([12 * 2 + 2.4, 12 - 3]);
    expect(rect?.args[2]).toBeCloseTo(7.2, 9);
    expect(rect?.args[3]).toBe(6);
    const big = draw(map, null, { cellPx: 40 }).find((c) => c.name === 'strokeRect');
    expect(big?.args[3]).toBe(9.6);
  });

  test('a secret door is dashed where a door is solid', () => {
    const secret = edgeCalls({ kind: 'secretDoor', state: 'closed' });
    const plain = edgeCalls({ kind: 'door', state: 'closed' });
    expect(secret.filter((c) => c.name === 'stroke').every((c) => c.dash.length === 2)).toBe(true);
    expect(plain.filter((c) => c.name === 'stroke').every((c) => c.dash.length === 0)).toBe(true);
    expect(secret.find((c) => c.name === 'stroke')?.dash).toEqual([6, 4]);
    const reset = draw(
      paintEdge(
        blankMap(5, 5),
        { axis: 'horizontal', index: 7 },
        { kind: 'secretDoor', state: 'open' },
      ),
    );
    const lastDash = [...reset].reverse().find((c) => c.name === 'setLineDash');
    expect(lastDash?.args).toEqual([[]]);
  });

  test('edges of every kind differ from one another', () => {
    const shape = (edge: Edge) =>
      JSON.stringify(
        edgeCalls(edge).map(({ name, args, lineWidth, dash }) => [name, args, lineWidth, dash]),
      );
    const kinds: Edge[] = [
      { kind: 'wall' },
      { kind: 'window' },
      { kind: 'door', state: 'closed' },
      { kind: 'door', state: 'open' },
      { kind: 'door', state: 'locked' },
      { kind: 'secretDoor', state: 'closed' },
    ];
    expect(new Set(kinds.map(shape)).size).toBe(kinds.length);
  });

  test('terrain is filled and marked by pattern, not by colour alone', () => {
    const base = blankMap(5, 5);
    const normal = draw(base);
    const marked = (terrain: 'water' | 'difficult' | 'impassable') =>
      draw(paintTerrain(base, { x: 1, y: 2 }, terrain, 1));
    const fills = (calls: Call[], style: string) =>
      calls.filter((c) => c.name === 'fillRect' && c.fillStyle === style);
    expect(fills(normal, 'water')).toHaveLength(0);
    const cellLines = (calls: Call[], style: string) =>
      lines(calls.filter((c) => c.strokeStyle === style && c.lineWidth === 1.5));

    const water = marked('water');
    expect(fills(water, 'water')[0]?.args).toEqual([40, 80, 40, 40]);
    expect(cellLines(water, 'ink')).toEqual([
      [46, 92],
      [74, 92],
      [46, 104],
      [74, 104],
    ]);

    const difficult = marked('difficult');
    expect(fills(difficult, 'difficult')[0]?.args).toEqual([40, 80, 40, 40]);
    expect(cellLines(difficult, 'ink')).toEqual([
      [50, 120],
      [80, 90],
      [60, 120],
      [80, 100],
      [70, 120],
      [80, 110],
    ]);

    const impassable = marked('impassable');
    expect(fills(impassable, 'impassable')[0]?.args).toEqual([40, 80, 40, 40]);
    expect(cellLines(impassable, 'paper')).toEqual([
      [44, 84],
      [76, 116],
      [76, 84],
      [44, 116],
    ]);
    expect(strokes(impassable).filter((c) => c.lineWidth === 1.5)).toHaveLength(2);
  });

  test('only what is in the window is drawn, whatever the scroll', () => {
    let map = blankMap(20, 20);
    map = paintTerrain(map, { x: 0, y: 0 }, 'water', 1);
    map = paintTerrain(map, { x: 12, y: 12 }, 'water', 1);
    map = paintTerrain(map, { x: 19, y: 19 }, 'water', 1);
    map = paintEdge(map, { axis: 'horizontal', index: 0 }, { kind: 'wall' });
    map = paintEdge(map, { axis: 'vertical', index: 12 * 21 + 12 }, { kind: 'wall' });
    const calls = draw(map, null, { scrollX: 400, scrollY: 400, width: 200, height: 200 });
    expect(calls.find((c) => c.name === 'clearRect')?.args).toEqual([0, 0, 200, 200]);
    expect(calls.find((c) => c.name === 'translate')?.args).toEqual([10 - 400, 10 - 400]);
    const water = calls.filter((c) => c.name === 'fillRect' && c.fillStyle === 'water');
    expect(water.map((c) => c.args)).toEqual([[480, 480, 40, 40]]);
    expect(strokes(calls).filter((c) => c.strokeStyle === 'grid')).toHaveLength(7 + 7);
    expect(withInk(calls).filter((c) => c.lineWidth === 4)).toHaveLength(1);
    const gridLines = calls.filter((c) => c.name === 'lineTo' && c.strokeStyle === 'grid');
    expect(gridLines[0]?.args).toEqual([360, 600]);
    expect(gridLines.at(-1)?.args).toEqual([600, 600]);
  });

  test('the first and last visible column and row are included, the ones after are not', () => {
    let map = blankMap(20, 20);
    for (const x of [8, 9, 14, 15]) map = paintTerrain(map, { x, y: 9 }, 'water', 1);
    const water = draw(map, null, { scrollX: 400, scrollY: 400, width: 200, height: 200 })
      .filter((c) => c.name === 'fillRect' && c.fillStyle === 'water')
      .map((c) => c.args[0]);
    expect(water).toEqual([360, 560]);
  });

  test('a window at the top left of a small map shows all of it', () => {
    const calls = draw(blankMap(6, 4), null, { width: 400, height: 400 });
    expect(strokes(calls).filter((c) => c.strokeStyle === 'grid')).toHaveLength(7 + 5);
  });

  test('the cursor is two rings, accent outside and paper inside, so it shows on any terrain', () => {
    const none = draw(blankMap(6, 4));
    expect(none.filter((c) => c.name === 'strokeRect')).toHaveLength(0);
    const calls = draw(blankMap(6, 4), { x: 2, y: 1 });
    const frame = calls.filter((c) => c.name === 'strokeRect');
    expect(frame).toHaveLength(2);
    expect(frame[0]).toMatchObject({ args: [82, 42, 36, 36], strokeStyle: 'accent', lineWidth: 3 });
    expect(frame[1]).toMatchObject({ args: [85, 45, 30, 30], strokeStyle: 'paper', lineWidth: 2 });
  });
});

describe('backingRatio', () => {
  test('is the screen ratio while the canvas is small', () => {
    expect(backingRatio(2, 1000, 700)).toBe(2);
    expect(backingRatio(3, 1280, 800)).toBe(3);
  });

  test('is cut so that the backing store stays under 16 million pixels', () => {
    expect(MAX_BACKING_PIXELS).toBe(16_000_000);
    const ratio = backingRatio(2, 4340, 4340);
    expect(ratio).toBeLessThan(1);
    expect(4340 * ratio * 4340 * ratio).toBeCloseTo(16_000_000, 0);
    expect(backingRatio(3, 2000, 2000)).toBe(2);
    expect(backingRatio(4, 2000, 2000)).toBe(2);
    expect(
      backingRatio(2, 2828, 2828) * 2828 * (backingRatio(2, 2828, 2828) * 2828),
    ).toBeLessThanOrEqual(16_000_000);
  });
});

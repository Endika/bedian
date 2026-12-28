import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { placeLight, updateLight } from '../../../src/application/board/editor/commands/lights';
import { paintEdge, paintTerrain } from '../../../src/application/board/editor/commands/paint';
import { placeToken } from '../../../src/application/board/editor/commands/tokens';
import { createZone } from '../../../src/application/board/editor/commands/zones';
import { fogShadeOf } from '../../../src/application/board/table/fogShade';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { drawMinimap } from '../../../src/ui/maps/drawMinimap';
import { type Call, PALETTE, recordingContext } from './fakeContext';

const frame = { scale: 4, width: 40, height: 32 };
const shown = { x: 2, y: 3, width: 20, height: 10 };

function draw(map: GridMap) {
  const ctx = recordingContext();
  drawMinimap(ctx, map, frame, shown, PALETTE, 2);
  return ctx.calls;
}

const named = (calls: Call[], name: string) => calls.filter((c) => c.name === name);

describe('drawMinimap floor', () => {
  test('a material is a flat cell of its colour, by day', () => {
    const map = blankMap(10, 8);
    const painted = { ...map, floor: map.floor.map((m, i) => (i === 11 || i === 12 ? 'sand' : m)) };
    const calls = draw(painted);
    const fill = calls.findIndex((c) => c.name === 'fill' && c.fillStyle === '#dcc58d');
    expect(fill).toBeGreaterThan(-1);
    const rects = calls
      .slice(0, fill)
      .filter((c) => c.name === 'rect')
      .slice(-2);
    expect(rects.map((c) => c.args)).toEqual([
      [4, 4, 4, 4],
      [8, 4, 4, 4],
    ]);
  });

  test('one fill for each material, and none when there are none', () => {
    const map = blankMap(10, 8);
    const two = {
      ...map,
      floor: map.floor.map((m, i) => (i === 0 ? 'sand' : i === 1 ? 'wood' : m)),
    };
    const fills = (calls: Call[]) =>
      calls.filter((c) => c.name === 'fill' && String(c.fillStyle).startsWith('#'));
    expect(fills(draw(two)).map((c) => c.fillStyle)).toEqual(['#dcc58d', '#a2713f']);
    expect(fills(draw(map))).toEqual([]);
  });
});

describe('drawMinimap', () => {
  test('scales for the pixel ratio, clears and lays the ground over the whole frame', () => {
    const calls = draw(blankMap(10, 8));
    expect(calls.slice(0, 4).map((c) => [c.name, c.args])).toEqual([
      ['save', []],
      ['scale', [2, 2]],
      ['clearRect', [0, 0, 40, 32]],
      ['fillRect', [0, 0, 40, 32]],
    ]);
    expect(calls[3]?.fillStyle).toBe('ground');
    expect(calls.at(-1)?.name).toBe('restore');
  });

  test('terrain and zones are flat cells of their colour', () => {
    let map = paintTerrain(blankMap(10, 8), { x: 2, y: 1 }, 'water', 1);
    map = paintTerrain(map, { x: 3, y: 1 }, 'impassable', 1);
    map = paintTerrain(map, { x: 4, y: 1 }, 'difficult', 1);
    map = createZone(map, { id: 'z', kind: 'trap', name: 'T', cells: [25] });
    const calls = draw(map);
    const fillOf = (x: number) => {
      const at = calls.findIndex((c) => c.name === 'rect' && c.args[0] === x && c.args[1] === 4);
      return calls.slice(at).find((c) => c.name === 'fill')?.fillStyle;
    };
    expect(fillOf(8)).toBe('waterDeep');
    expect(fillOf(12)).toBe('impassable');
    expect(fillOf(16)).toBe('difficultDetail');
    const zone = calls.findIndex((c) => c.name === 'rect' && c.args.join() === '20,8,4,4');
    expect(calls.slice(zone).find((c) => c.name === 'fill')?.fillStyle).toMatch(/^rgb\(/);
  });

  test('a diagonal wall is a line of the wall colour from corner to corner of its cell', () => {
    const base = blankMap(10, 8);
    const map = {
      ...base,
      diagonals: base.diagonals.map((d, i) =>
        i === 12 ? ('backslash' as const) : i === 25 ? ('slash' as const) : d,
      ),
    };
    const calls = draw(map);
    const lines = calls
      .filter((c) => c.name === 'moveTo' || c.name === 'lineTo')
      .map((c) => c.args);
    expect(lines).toEqual([
      [8, 4],
      [12, 8],
      [20, 12],
      [24, 8],
    ]);
    expect(named(calls, 'stroke')[0]?.strokeStyle).toBe('wall');
  });

  test('every edge that is not empty is one line of the wall colour, at least 1 px wide', () => {
    let map = paintEdge(blankMap(10, 8), { axis: 'horizontal', index: 12 }, { kind: 'wall' });
    map = paintEdge(map, { axis: 'vertical', index: 13 }, { kind: 'window' });
    const calls = draw(map);
    const lines = calls
      .filter((c) => c.name === 'moveTo' || c.name === 'lineTo')
      .map((c) => c.args);
    expect(lines).toEqual([
      [8, 4],
      [12, 4],
      [8, 4],
      [8, 8],
    ]);
    const wall = named(calls, 'stroke')[0];
    expect(wall?.strokeStyle).toBe('wall');
    expect(wall?.lineWidth).toBe(1.2);
    const tiny = recordingContext();
    drawMinimap(tiny, map, { scale: 1, width: 10, height: 8 }, shown, PALETTE, 1);
    expect(named(tiny.calls, 'stroke')[0]?.lineWidth).toBe(1);
  });

  describe('doors', () => {
    const strokes = (map: GridMap) => {
      const calls = draw(map);
      const at = (index: number) => {
        const stroke = named(calls, 'stroke')[index] as Call;
        const end = calls.indexOf(stroke);
        const start = calls
          .slice(0, end)
          .map((c) => c.name)
          .lastIndexOf('beginPath');
        return {
          colour: stroke.strokeStyle,
          lines: calls
            .slice(start, end)
            .filter((c) => c.name === 'moveTo' || c.name === 'lineTo')
            .map((c) => c.args),
        };
      };
      return { at, count: named(calls, 'stroke').length - 1 };
    };

    test('a closed door is a wall with a gap bridged in the colour of doors', () => {
      const map = paintEdge(
        blankMap(10, 8),
        { axis: 'horizontal', index: 12 },
        { kind: 'door', state: 'closed' },
      );
      const { at, count } = strokes(map);
      expect(at(0).lines).toEqual([]);
      expect(at(1).lines).toEqual([
        [8, 4],
        [9, 4],
        [11, 4],
        [12, 4],
      ]);
      expect(at(2)).toEqual({
        colour: 'door',
        lines: [
          [9, 4],
          [11, 4],
        ],
      });
      expect(at(1).colour).toBe('wall');
      expect(count).toBe(2);
    });

    test('an open door leaves the gap empty, and a locked one or a secret one is bridged', () => {
      let map = paintEdge(
        blankMap(10, 8),
        { axis: 'vertical', index: 13 },
        { kind: 'door', state: 'open' },
      );
      expect(strokes(map).at(1).lines).toEqual([
        [8, 4],
        [8, 5],
        [8, 7],
        [8, 8],
      ]);
      expect(strokes(map).count).toBe(1);
      map = paintEdge(map, { axis: 'horizontal', index: 12 }, { kind: 'door', state: 'locked' });
      map = paintEdge(
        map,
        { axis: 'horizontal', index: 23 },
        { kind: 'secretDoor', state: 'closed' },
      );
      expect(strokes(map).at(2).lines).toEqual([
        [9, 4],
        [11, 4],
        [13, 8],
        [15, 8],
      ]);
    });
  });

  test('lights and tokens are dots, the tokens in the colour of their side', () => {
    let map = placeLight(blankMap(10, 8), {
      id: 'l',
      x: 1,
      y: 1,
      brightFeet: 5,
      dimFeet: 5,
      color: '#ffcc66',
      flicker: 'none',
    });
    map = placeToken(map, {
      id: 't',
      x: 4,
      y: 2,
      category: 'large',
      label: 'Ogro',
      kind: 'monster',
      side: 'foe',
      hidden: false,
      monsterId: null,
    });
    const calls = draw(map);
    const arcs = named(calls, 'arc').map((c) => c.args.slice(0, 3));
    expect(arcs).toEqual([
      [6, 6, 1.5],
      [20, 12, 3.2],
    ]);
    const fills = named(calls, 'fill').map((c) => c.fillStyle);
    expect(fills.slice(-2)).toEqual(['#ffcc66', 'sideFoe']);
  });

  test('the part on the screen is framed in gold over a halo', () => {
    const calls = named(draw(blankMap(10, 8)), 'strokeRect');
    expect(calls.map((c) => [c.strokeStyle, c.args])).toEqual([
      ['wallCase', [2, 3, 20, 10]],
      ['gold', [2, 3, 20, 10]],
    ]);
  });

  test('with no part on the screen, there is no frame at all', () => {
    const ctx = recordingContext();
    drawMinimap(ctx, blankMap(10, 8), frame, null, PALETTE, 2);
    expect(named(ctx.calls, 'strokeRect')).toEqual([]);
    expect(ctx.calls.at(-1)?.name).toBe('restore');
  });
});

describe('drawMinimap with a fog', () => {
  const fogged = fogShadeOf(
    Array.from({ length: 80 }, (_, i) => (i === 0 ? 'unexplored' : 'visible')),
    10,
    8,
  );

  test('covers what the party has not seen, a square a cell, under the dots', () => {
    const map = placeToken(blankMap(10, 8), {
      id: 't',
      x: 3,
      y: 3,
      category: 'medium',
      label: 'Orco',
      kind: 'monster',
      side: 'foe',
      hidden: false,
      monsterId: null,
    });
    const ctx = recordingContext();
    drawMinimap(ctx, map, frame, shown, PALETTE, 2, fogged);
    const squares = named(ctx.calls, 'fillRect').filter((c) => c.fillStyle === 'fog');
    expect(squares.map((c) => c.args)).toEqual([
      [0, 0, 4, 4],
      [0, 0, 4, 4],
    ]);
    const fogAt = ctx.calls.findIndex((c) => c.fillStyle === 'fog' && c.name === 'fillRect');
    const dotAt = ctx.calls.findIndex((c) => c.name === 'arc');
    expect(dotAt).toBeGreaterThan(fogAt);
  });

  test('lays the unexplored over again as one solid block a run, so that no seam between cells shows the map', () => {
    const row = fogShadeOf(
      Array.from({ length: 80 }, (_, i) => (i < 3 ? 'unexplored' : 'visible')),
      10,
      8,
    );
    const ctx = recordingContext();
    drawMinimap(ctx, blankMap(10, 8), frame, shown, PALETTE, 2, row);
    const solid = named(ctx.calls, 'fillRect').filter(
      (c) => c.fillStyle === 'fog' && c.alpha === 1,
    );
    expect(solid.map((c) => c.args)).toEqual([
      [0, 0, 4, 4],
      [4, 0, 4, 4],
      [8, 0, 4, 4],
      [0, 0, 12, 4],
    ]);
  });

  test('shows the dot of a light only on a clear cell', () => {
    const lamp = {
      id: 'l',
      x: 0,
      y: 0,
      brightFeet: 5,
      dimFeet: 5,
      color: '#ffcc66',
      flicker: 'none' as const,
    };
    const map = placeLight(placeLight(blankMap(10, 8), lamp), { ...lamp, id: 'm', x: 2, y: 1 });
    const ctx = recordingContext();
    drawMinimap(ctx, map, frame, shown, PALETTE, 2, fogged);
    expect(named(ctx.calls, 'arc').map((c) => c.args.slice(0, 2))).toEqual([[10, 6]]);
  });

  test('shows no dot of a hidden light', () => {
    const lamp = { x: 2, y: 1, brightFeet: 5, dimFeet: 5, color: '#ffcc66' };
    const lit = placeLight(blankMap(10, 8), { ...lamp, id: 'l', flicker: 'none' });
    const ctx = recordingContext();
    drawMinimap(ctx, updateLight(lit, 'l', { hidden: true }), frame, shown, PALETTE, 2);
    expect(named(ctx.calls, 'arc')).toHaveLength(0);
  });

  test('without it nothing is covered', () => {
    const ctx = recordingContext();
    drawMinimap(ctx, blankMap(10, 8), frame, shown, PALETTE, 2);
    expect(named(ctx.calls, 'fillRect').filter((c) => c.fillStyle === 'fog')).toHaveLength(0);
  });
});

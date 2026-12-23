import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { placeProp } from '../../../../src/application/board/editor/commands/props';
import { placeToken } from '../../../../src/application/board/editor/commands/tokens';
import { createZone } from '../../../../src/application/board/editor/commands/zones';
import type { Selection } from '../../../../src/application/board/editor/entities';
import type { Point } from '../../../../src/application/board/editor/snapToEdge';
import {
  endStroke,
  type Hand,
  moveStroke,
  type Stroke,
  startStroke,
} from '../../../../src/application/board/editor/stroke';
import {
  applyToolAt,
  DEFAULT_SETTINGS,
  type ToolSettings,
} from '../../../../src/application/board/editor/tools';
import { horizontalIndex, NO_EDGE, verticalIndex } from '../../../../src/domain/board/edges';
import type { GridMap, SizeCategory } from '../../../../src/domain/board/GridMap';

const CELL = 10;
const MAP = blankMap(8, 6);
const OUTSIDE = { x: -50, y: -50 };

const middle = (x: number, y: number): Point => ({ x: (x + 0.5) * CELL, y: (y + 0.5) * CELL });
const corner = (x: number, y: number): Point => ({ x: x * CELL, y: y * CELL });
const across = (y: number, ...columns: number[]) =>
  columns.map((x) => ({ axis: 'horizontal', index: horizontalIndex(8, x, y) }));
const down = (x: number, ...rows: number[]) =>
  rows.map((y) => ({ axis: 'vertical', index: verticalIndex(8, x, y) }));

function holding(settings: Partial<ToolSettings>): Hand {
  let made = 0;
  return {
    settings: { ...DEFAULT_SETTINGS, ...settings },
    cellPx: CELL,
    newId: () => `new-${++made}`,
  };
}

/** The stroke that goes through all the points. */
function draw(
  hand: Hand,
  [first, ...rest]: Point[],
  { map = MAP, picked = null }: { map?: GridMap; picked?: Selection | null } = {},
): Stroke {
  const stroke = startStroke(map, picked, first as Point, hand) as Stroke;
  return rest.reduce((drawn, point) => moveStroke(drawn, point, hand), stroke);
}

const token = (map: GridMap, id: string, x: number, y: number, category: SizeCategory = 'medium') =>
  placeToken(map, {
    id,
    label: id,
    x,
    y,
    category,
    kind: 'monster',
    side: 'foe',
    hidden: false,
    monsterId: null,
  });
const zone = (map: GridMap, id: string, cells: number[]) =>
  createZone(map, { id, kind: 'trap', name: id, cells });

describe('laying walls', () => {
  const wall = holding({ tool: 'wall' });

  test('a press on a line lays that edge, and one in the middle of a cell lays none', () => {
    const pressed = draw(wall, [{ x: 25, y: 20 }]);
    expect(pressed.run).toEqual(across(2, 2));
    expect(pressed.map).not.toBe(MAP);
    const missed = draw(wall, [middle(2, 2)]);
    expect(missed.run).toEqual([]);
    expect(missed.map).toBe(MAP);
  });

  test('follows the axis of the stroke from where it began, once it has gone half a cell', () => {
    const near = draw(wall, [corner(2, 2), { x: 24.9, y: 20 }]);
    expect(near.axis).toBeNull();
    const pressed = draw(wall, [corner(2, 2)]);
    expect(moveStroke(pressed, { x: 24.9, y: 20 }, wall).run).toBe(pressed.run);
    const half = draw(wall, [corner(2, 2), { x: 25, y: 20 }]);
    expect(half.axis).toBe('horizontal');
    const falling = draw(wall, [corner(2, 2), { x: 20, y: 24 }, { x: 20, y: 45 }]);
    expect(falling.axis).toBe('vertical');
    expect(falling.run).toEqual(down(2, 2, 3, 4));
  });

  test('forgets the edge of the press when it is of the other axis', () => {
    const edge = horizontalIndex(8, 2, 2);
    expect(draw(wall, [corner(2, 2)]).map.edges.horizontal[edge]).not.toBe(NO_EDGE);
    expect(draw(wall, [corner(2, 2), { x: 20, y: 35 }]).map.edges.horizontal[edge]).toBe(NO_EDGE);
  });

  test('lays from where it began, not from where its direction was clear', () => {
    const stroke = draw(wall, [
      { x: 29, y: 20 },
      { x: 31, y: 20 },
      { x: 45, y: 20 },
    ]);
    expect(new Set(stroke.run.map(({ index }) => index))).toEqual(
      new Set(across(2, 2, 3, 4).map(({ index }) => index)),
    );
  });

  test('keeps the axis and what it has laid while it goes on', () => {
    const long = draw(wall, [
      { x: 21, y: 20 },
      { x: 35, y: 20 },
      { x: 55, y: 21 },
    ]);
    expect(new Set(long.run.map(({ index }) => index))).toEqual(
      new Set(across(2, 2, 3, 4, 5).map(({ index }) => index)),
    );
    expect(long.run.every(({ axis }) => axis === 'horizontal')).toBe(true);
    for (const { index } of across(2, 2, 3, 4, 5))
      expect(long.map.edges.horizontal[index]).not.toBe(NO_EDGE);
    const turned = moveStroke(long, { x: 55, y: 45 }, wall);
    expect(turned.axis).toBe('horizontal');
    expect(turned.map.edges.vertical).toEqual(MAP.edges.vertical);
  });

  test('ends with the map drawn and nothing to say or go on with', () => {
    const stroke = draw(wall, [corner(2, 2), corner(4, 2)]);
    expect(endStroke(stroke, wall)).toEqual({ map: stroke.map, message: null, next: null });
  });
});

describe('painting the ground', () => {
  const difficult = (map: GridMap) =>
    map.terrain.flatMap((kind, index) => (kind === MAP.terrain[index] ? [] : [index]));

  test('paints the cell pressed and those along the stroke, from where it last was', () => {
    const brush = holding({ tool: 'terrain' });
    expect(difficult(draw(brush, [middle(1, 0)]).map)).toEqual([1]);
    expect(difficult(draw(brush, [middle(1, 0), middle(3, 0), middle(3, 1)]).map)).toEqual([
      1, 2, 3, 11,
    ]);
  });

  test('a press off the map paints nothing, and the stroke goes on from there', () => {
    const brush = holding({ tool: 'terrain' });
    const stroke = draw(brush, [OUTSIDE]);
    expect(stroke.map).toBe(MAP);
    expect(moveStroke(stroke, middle(0, 0), brush).last).toEqual(middle(0, 0));
  });

  test('filling a room is a matter of the press alone', () => {
    const fill = holding({ tool: 'floor', floorMode: 'fill', material: 'wood' });
    const { map } = draw(holding({ tool: 'wall' }), [corner(0, 3), corner(8, 3)]);
    const stroke = draw(fill, [middle(1, 0)], { map });
    expect(stroke.map).not.toBe(map);
    const further = moveStroke(stroke, middle(4, 4), fill);
    expect(further.map).toBe(stroke.map);
    expect(further.last).toEqual(middle(4, 4));
  });
});

test('a shape is drawn again whole from the press to where the pointer is', () => {
  const line = holding({ tool: 'shape', shape: 'line', smooth: false });
  const pressed = draw(line, [corner(1, 1)]);
  expect(pressed.map).toBe(MAP);
  expect(pressed.message).not.toBeNull();
  const straight = draw(line, [corner(1, 1), corner(4, 1)]);
  expect(straight.map).not.toBe(MAP);
  expect(draw(line, [corner(1, 1), corner(1, 5), corner(4, 1)]).map).toEqual(straight.map);
  expect(straight.last).toEqual(corner(4, 1));
  expect(endStroke(straight, line)).toMatchObject({ message: straight.message, next: null });
});

describe('a zone', () => {
  const paint = holding({ tool: 'zone' });

  test('takes the cells of the stroke, and a new one asks for its name', () => {
    const stroke = draw(paint, [middle(1, 0), middle(2, 0), middle(3, 0)]);
    expect(stroke.map.zones.map(({ cells }) => cells)).toEqual([[1, 2, 3]]);
    expect(endStroke(stroke, paint)).toEqual({
      map: stroke.map,
      message: 'Zona nueva: escribe su nombre.',
      next: 'name',
    });
  });

  test('the one that is picked grows, and says so without asking for a name', () => {
    const map = zone(MAP, 'a', [0]);
    const picked = { type: 'zone', id: 'a' } as const;
    const stroke = draw(paint, [middle(1, 0), middle(2, 0)], { map, picked });
    expect(stroke.map.zones.map(({ cells }) => cells)).toEqual([[0, 1, 2]]);
    const last = applyToolAt(
      zone(MAP, 'a', [0, 1]),
      paint.settings,
      { x: 2, y: 0 },
      picked,
      () => 'x',
    );
    expect(endStroke(stroke, paint)).toEqual({
      map: stroke.map,
      message: last.message,
      next: null,
    });
  });

  test('staying on the same cell does nothing twice', () => {
    const stroke = draw(paint, [middle(1, 0)]);
    const still = moveStroke(stroke, { x: 16, y: 6 }, paint);
    expect(still.map).toBe(stroke.map);
    expect(still.message).toBe(stroke.message);
  });

  test('goes on when the pointer comes back from off the map', () => {
    const back = draw(paint, [middle(0, 0), OUTSIDE, middle(1, 0)]);
    expect(back.map.zones[0]?.cells).toEqual(expect.arrayContaining([0, 1]));
  });
});

describe('picking and dragging', () => {
  const pick = holding({ tool: 'select' });
  const withToken = token(MAP, 'orc', 2, 2);
  const orc = { type: 'token', id: 'orc' } as const;

  test('nothing begins off the map', () => {
    expect(startStroke(withToken, null, OUTSIDE, pick)).toBeNull();
  });

  test('a press picks the piece and goes on to what is known of it', () => {
    const stroke = draw(pick, [middle(2, 2)], { map: withToken });
    expect(stroke.selection).toEqual(orc);
    expect(endStroke(stroke, pick)).toEqual({
      map: withToken,
      message: stroke.message,
      next: 'inspect',
    });
  });

  test('a press on an empty cell with nothing picked only says there is nothing', () => {
    const stroke = draw(pick, [middle(5, 5)], { map: withToken });
    expect(endStroke(stroke, pick)).toEqual({
      map: withToken,
      message: 'No hay nada en esa casilla.',
      next: null,
    });
  });

  test('a press on an empty cell lets go of what was picked', () => {
    const stroke = draw(pick, [middle(5, 5)], { map: withToken, picked: orc });
    expect(stroke.selection).toBeNull();
    expect(endStroke(stroke, pick)).toMatchObject({ next: null });
    expect(endStroke(stroke, pick)).not.toHaveProperty('picked');
  });

  test('a piece is dragged by where it was taken', () => {
    const map = placeProp(MAP, 'table', { x: 1, y: 1 }, 0, () => 'desk');
    const [desk] = map.props ?? [];
    expect(desk).toBeDefined();
    const moved = draw(pick, [middle(2, 1), middle(5, 3)], { map });
    expect(moved.map.props).toEqual([{ ...desk, x: 4, y: 3 }]);
    const ogre = token(MAP, 'Ogro', 1, 1, 'large');
    const led = draw(pick, [middle(2, 2), middle(5, 4)], { map: ogre });
    expect(led.map.tokens[0]).toMatchObject({ x: 4, y: 3 });
    expect(led.message).toBe('«Ogro» movido.');
    expect(endStroke(led, pick)).toMatchObject({ map: led.map, message: '«Ogro» movido.' });
  });

  test('a light is dragged too, but not with the tool that puts them', () => {
    const lamp = holding({ tool: 'light' });
    const { map } = draw(lamp, [middle(1, 1)]);
    const [light] = map.lights;
    const moved = draw(pick, [middle(1, 1), middle(3, 4)], { map });
    expect(moved.map.lights).toEqual([{ ...light, x: 3, y: 4 }]);
    expect(draw(lamp, [middle(1, 1), middle(3, 4)], { map }).map).toBe(map);
  });

  test('of several pieces, the one that was taken is led by its own corner', () => {
    const ogre = token(token(MAP, 'Orco', 6, 5), 'Ogro', 1, 1, 'large');
    const led = draw(pick, [middle(2, 2), middle(5, 4)], { map: ogre });
    expect(led.map.tokens.map(({ x, y }) => [x, y])).toEqual([
      [6, 5],
      [4, 3],
    ]);
    const lamp = holding({ tool: 'light' });
    const { map } = draw(lamp, [middle(3, 3)], { map: draw(lamp, [middle(1, 1)]).map });
    const [first, second] = map.lights;
    const lit = { ...map, lights: [first, { ...second, id: 'second' }] } as GridMap;
    const moved = draw(pick, [middle(3, 3), middle(3, 4)], { map: lit });
    expect(moved.map.lights.map(({ x, y }) => [x, y])).toEqual([
      [1, 1],
      [3, 4],
    ]);
    const chairs = placeProp(
      placeProp(MAP, 'table', { x: 0, y: 0 }, 0, () => 'one'),
      'table',
      { x: 4, y: 3 },
      0,
      () => 'two',
    );
    const pushed = draw(pick, [middle(5, 3), middle(5, 4)], { map: chairs });
    expect(pushed.map.props?.map(({ x, y }) => [x, y])).toEqual([
      [0, 0],
      [4, 4],
    ]);
  });

  test('a zone has no corner to be led by, even named as a prop is', () => {
    const map = zone(
      placeProp(MAP, 'table', { x: 4, y: 3 }, 0, () => 'a'),
      'a',
      [0],
    );
    expect(draw(pick, [middle(0, 0)], { map }).grab).toBeNull();
  });

  test('a piece that cannot land stays where it was and says why; back where it was, only that it is picked', () => {
    const map = token(withToken, 'elf', 4, 2);
    const stroke = draw(pick, [middle(2, 2), middle(4, 2)], { map });
    expect(stroke.map).toBe(map);
    const picked = draw(pick, [middle(2, 2)], { map }).message;
    expect(stroke.message).not.toBe(picked);
    expect(moveStroke(stroke, middle(2, 2), pick).message).toBe(picked);
  });

  test('off the map the piece stays where it last was', () => {
    const stroke = draw(pick, [middle(2, 2), middle(3, 2)], { map: withToken });
    expect(moveStroke(stroke, OUTSIDE, pick).map).toBe(stroke.map);
  });

  test('a zone is picked but not dragged', () => {
    const map = zone(MAP, 'a', [0]);
    const stroke = draw(pick, [middle(0, 0), middle(3, 3)], { map });
    expect(stroke.map).toBe(map);
    expect(stroke.selection).toEqual({ type: 'zone', id: 'a' });
  });

  describe('a second touch', () => {
    const stack = zone(withToken, 'a', [18]);
    const under = { type: 'zone', id: 'a' } as const;

    test('on the piece already picked goes on to the one below', () => {
      const end = endStroke(draw(pick, [middle(2, 2)], { map: stack, picked: orc }), pick);
      expect(end).toMatchObject({ map: stack, picked: under, next: 'inspect' });
      expect(end.message).toBe(
        applyToolAt(stack, pick.settings, { x: 2, y: 2 }, orc, () => '').message,
      );
    });

    test('with nothing below stays on it, with nothing new to look at', () => {
      const end = endStroke(draw(pick, [middle(2, 2)], { map: withToken, picked: orc }), pick);
      expect(end).toMatchObject({ picked: orc, next: null });
    });

    test('is not one when it picks another piece, ends elsewhere, moves it or has another tool', () => {
      const other = draw(pick, [middle(2, 2)], { map: stack, picked: { type: 'light', id: 'l' } });
      expect(endStroke(other, pick)).not.toHaveProperty('picked');
      const zoneAway = draw(pick, [middle(2, 2), middle(2, 4)], {
        map: zone(MAP, 'a', [18]),
        picked: under,
      });
      expect(endStroke(zoneAway, pick)).not.toHaveProperty('picked');
      const moved = draw(pick, [middle(2, 2), middle(3, 2)], { map: stack, picked: orc });
      expect(endStroke(moved, pick)).not.toHaveProperty('picked');
      const placing = holding({ tool: 'token' });
      const placed = draw(placing, [middle(2, 2)], { map: withToken, picked: orc });
      expect(endStroke(placed, placing)).not.toHaveProperty('picked');
    });
  });
});

import { describe, expect, test } from 'vitest';
import { LIGHT_PRESETS } from '../../../../src/application/board/editor/entities';
import { buildMapFromPlan } from '../../../../src/application/board/generated/buildMap';
import { MAP_NAME_MAX_LENGTH } from '../../../../src/application/board/MapRepository';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import { type Cell, edgeBetween } from '../../../../src/domain/board/edges';
import type { Edge, GridMap } from '../../../../src/domain/board/GridMap';
import {
  LIGHT_KINDS,
  PLAN_LIMITS,
  type RoomPlan,
} from '../../../../src/domain/board/plan/RoomPlan';
import { PLAN } from '../../../domain/board/plan/planFixtures';

const counter = () => {
  let next = 0;
  return () => `id-${++next}`;
};

/** The edge between two cells that share a side. */
function edgeOf(map: GridMap, a: Cell, b: Cell): Edge {
  const { axis, index } = edgeBetween(map.width, map.height, a, b) as NonNullable<
    ReturnType<typeof edgeBetween>
  >;
  return map.edges[axis][index] as Edge;
}

const cell = (map: GridMap, x: number, y: number) => y * map.width + x;

const single = (over: Partial<RoomPlan['rooms'][number]> = {}): RoomPlan => ({
  name: 'Celda',
  ambientLight: 'dim',
  rooms: [{ id: 'a', name: 'Celda', x: 3, y: 4, width: 2, height: 2, material: null, ...over }],
  doors: [],
  lights: [],
});

describe('the floor of a plan', () => {
  test('has no material where the plan has none, rooms or rock', () => {
    const map = buildMapFromPlan(PLAN, counter());
    expect(map.floor).toHaveLength(map.width * map.height);
    expect(map.floor.every((material) => material === null)).toBe(true);
  });

  test('is the material of each room on its cells and the rule that comes with it', () => {
    const plan: RoomPlan = {
      ...PLAN,
      rooms: PLAN.rooms.map((one, at) => ({
        ...one,
        material: (['cobble', 'mud', 'carpet'] as const)[at] ?? null,
      })),
    };
    const map = buildMapFromPlan(plan, counter());
    const at = (x: number, y: number) => cell(map, x + 1, y + 1);
    expect(map.floor[at(0, 0)]).toBe('cobble');
    expect(map.terrain[at(0, 0)]).toBe('normal');
    expect(map.floor[at(6, 1)]).toBe('mud');
    expect(map.terrain[at(6, 1)]).toBe('difficult');
    expect(map.floor[at(11, 0)]).toBe('carpet');
    expect(map.floor[cell(map, 0, 0)]).toBeNull();
    expect(map.terrain[cell(map, 0, 0)]).toBe('impassable');
    expect(map.floor.filter((material) => material === 'mud')).toHaveLength(10);
    expect(() => assertGridMap(map)).not.toThrow();
  });

  test('a map with materials is one that the codec stores as version 4', () => {
    const map = buildMapFromPlan(single({ material: 'ice' }), counter());
    expect(map.floor.filter((material) => material === 'ice')).toHaveLength(4);
    expect(map.terrain.filter((terrain) => terrain === 'difficult')).toHaveLength(4);
  });
});

describe('the map of a plan', () => {
  const planMap = () => buildMapFromPlan(PLAN, counter());

  test('is as big as the rooms with a cell of margin around them, on a smooth grid, with fog', () => {
    const map = planMap();
    expect([map.width, map.height]).toStrictEqual([20, 8]);
    expect(map).toMatchObject({
      cellFeet: 5,
      grid: { cellPx: 64, offsetX: 0, offsetY: 0 },
      background: null,
      fog: true,
      tokens: [],
      ambience: [],
      ambientLight: 'dark',
    });
  });

  test('is one that the rules of every map accept', () => {
    const map = planMap();
    expect(() => assertGridMap(map)).not.toThrow();
  });

  test('has normal terrain on the floor of the rooms and rock everywhere else', () => {
    const map = planMap();
    const floor = map.terrain.flatMap((terrain, index) => (terrain === 'normal' ? [index] : []));
    const expected = PLAN.rooms.flatMap((room) =>
      Array.from({ length: room.width * room.height }, (_, n) =>
        cell(map, room.x + 1 + (n % room.width), room.y + 1 + Math.floor(n / room.width)),
      ),
    );
    expect(floor).toStrictEqual(expected.sort((a, b) => a - b));
    expect(map.terrain.filter((terrain) => terrain === 'impassable')).toHaveLength(
      20 * 8 - expected.length,
    );
  });

  test('has walls around every room, and nothing inside a room or in the rock', () => {
    const map = planMap();
    expect(edgeOf(map, { x: 1, y: 1 }, { x: 1, y: 0 })).toStrictEqual({ kind: 'wall' });
    expect(edgeOf(map, { x: 1, y: 1 }, { x: 0, y: 1 })).toStrictEqual({ kind: 'wall' });
    expect(edgeOf(map, { x: 3, y: 4 }, { x: 3, y: 5 })).toStrictEqual({ kind: 'wall' });
    expect(edgeOf(map, { x: 2, y: 2 }, { x: 3, y: 2 })).toStrictEqual({ kind: 'none' });
    expect(edgeOf(map, { x: 0, y: 0 }, { x: 1, y: 0 })).toStrictEqual({ kind: 'none' });
    expect(edgeOf(map, { x: 19, y: 7 }, { x: 18, y: 7 })).toStrictEqual({ kind: 'none' });
  });

  test('has a door in the middle of the wall that two rooms share, in the state of the plan', () => {
    const map = planMap();
    expect(edgeOf(map, { x: 6, y: 2 }, { x: 7, y: 2 })).toStrictEqual({
      kind: 'door',
      state: 'open',
    });
    expect(edgeOf(map, { x: 11, y: 2 }, { x: 12, y: 2 })).toStrictEqual({
      kind: 'door',
      state: 'locked',
    });
    expect(edgeOf(map, { x: 6, y: 3 }, { x: 7, y: 3 })).toStrictEqual({ kind: 'wall' });
    expect(edgeOf(map, { x: 6, y: 1 }, { x: 7, y: 1 })).toStrictEqual({ kind: 'wall' });
  });

  test('has a wall where two rooms touch and no door joins them', () => {
    const touching: RoomPlan = {
      ...single(),
      rooms: [
        { id: 'a', name: 'A', x: 0, y: 0, width: 2, height: 2, material: null },
        { id: 'b', name: 'B', x: 2, y: 0, width: 2, height: 2, material: null },
      ],
    };
    const built = buildMapFromPlan(touching, counter());
    expect(edgeOf(built, { x: 2, y: 1 }, { x: 3, y: 1 })).toStrictEqual({ kind: 'wall' });
  });

  test('has a door in the wall between a room and the one below it, in the middle of three cells', () => {
    const stacked: RoomPlan = {
      ...single(),
      rooms: [
        { id: 'a', name: 'A', x: 0, y: 0, width: 3, height: 2, material: null },
        { id: 'b', name: 'B', x: 0, y: 2, width: 3, height: 2, material: null },
      ],
      doors: [{ from: 'b', to: 'a', state: 'closed' }],
    };
    const built = buildMapFromPlan(stacked, counter());
    expect(edgeOf(built, { x: 2, y: 2 }, { x: 2, y: 3 })).toStrictEqual({
      kind: 'door',
      state: 'closed',
    });
    expect(edgeOf(built, { x: 1, y: 2 }, { x: 1, y: 3 })).toStrictEqual({ kind: 'wall' });
    expect(edgeOf(built, { x: 3, y: 2 }, { x: 3, y: 3 })).toStrictEqual({ kind: 'wall' });
  });

  test('has one area zone for each room, with its name and its cells in order', () => {
    const map = planMap();
    expect(
      map.zones.map(({ id, kind, name, dc, skillId }) => ({ id, kind, name, dc, skillId })),
    ).toStrictEqual([
      { id: 'id-1', kind: 'area', name: 'Entrada', dc: null, skillId: null },
      { id: 'id-2', kind: 'area', name: 'Pasillo', dc: null, skillId: null },
      { id: 'id-3', kind: 'area', name: 'Sala del altar', dc: null, skillId: null },
    ]);
    expect(map.zones[1]?.cells).toStrictEqual(
      [2, 3].flatMap((y) => [7, 8, 9, 10, 11].map((x) => cell(map, x, y))),
    );
  });

  test('has its lights with the preset of their kind: in the middle of the room, or in the cell asked', () => {
    const map = planMap();
    expect(map.lights).toStrictEqual([
      {
        id: 'id-4',
        x: 3,
        y: 2,
        brightFeet: 20,
        dimFeet: 20,
        color: '#ffb347',
        flicker: 'torch',
        tokenId: null,
      },
      {
        id: 'id-5',
        x: 15,
        y: 3,
        brightFeet: 30,
        dimFeet: 30,
        color: '#ffd27a',
        flicker: 'none',
        tokenId: null,
      },
    ]);
  });
});

describe('a room of one cell', () => {
  const built = () => buildMapFromPlan(single({ x: 3, y: 4, width: 1, height: 1 }), counter());

  test('is the only floor of the map, as the only cell of its zone', () => {
    const map = built();
    expect(
      map.terrain.flatMap((terrain, index) => (terrain === 'normal' ? [index] : [])),
    ).toStrictEqual([cell(map, 1, 1)]);
    expect(map.terrain).toHaveLength(25);
    expect(map.zones[0]?.cells).toStrictEqual([cell(map, 1, 1)]);
  });

  test('has four walls, and no other edge in the map is anything', () => {
    const map = built();
    const walls = (['horizontal', 'vertical'] as const).map((axis) =>
      map.edges[axis].flatMap((edge, index) => (edge.kind === 'wall' ? [index] : [])),
    );
    const around = [
      edgeBetween(5, 5, { x: 1, y: 0 }, { x: 1, y: 1 }),
      edgeBetween(5, 5, { x: 1, y: 1 }, { x: 1, y: 2 }),
      edgeBetween(5, 5, { x: 0, y: 1 }, { x: 1, y: 1 }),
      edgeBetween(5, 5, { x: 1, y: 1 }, { x: 2, y: 1 }),
    ];
    expect(walls).toStrictEqual(
      (['horizontal', 'vertical'] as const).map((axis) =>
        around.flatMap((edge) => (edge?.axis === axis ? [edge.index] : [])).sort((a, b) => a - b),
      ),
    );
    expect(map.edges.horizontal.every((edge) => edge.kind !== 'door')).toBe(true);
    expect(map.edges.vertical.every((edge) => edge.kind !== 'door')).toBe(true);
    expect(map.edges.horizontal).toHaveLength(5 * 6);
    expect(map.edges.vertical).toHaveLength(6 * 5);
  });

  test('has edges of rock that are none, also along the last row and column', () => {
    const map = built();
    expect(edgeOf(map, { x: 4, y: 4 }, { x: 3, y: 4 })).toStrictEqual({ kind: 'none' });
    expect(edgeOf(map, { x: 4, y: 4 }, { x: 4, y: 3 })).toStrictEqual({ kind: 'none' });
    expect(map.edges.horizontal.at(-1)).toStrictEqual({ kind: 'none' });
    expect(map.edges.vertical.at(-1)).toStrictEqual({ kind: 'none' });
  });
});

test('a plan that makes a map the rules refuse is not drawn', () => {
  expect(() => buildMapFromPlan(single({ name: '' }), counter())).toThrow();
});

describe('the size', () => {
  test('is moved to the corner whichever corner the plan starts from', () => {
    const near = buildMapFromPlan(single({ x: 0, y: 0 }), counter());
    const far = buildMapFromPlan(single({ x: 50, y: 40 }), counter());
    expect(far.edges).toStrictEqual(near.edges);
    expect(far.terrain).toStrictEqual(near.terrain);
  });

  test('is at least five cells a side, and grows with the rooms by one cell of margin on each side', () => {
    const small = buildMapFromPlan(single({ width: 1, height: 1 }), counter());
    expect([small.width, small.height]).toStrictEqual([5, 5]);
    const big = buildMapFromPlan(single({ width: 6, height: 8 }), counter());
    expect([big.width, big.height]).toStrictEqual([8, 10]);
  });

  test('has the lights of a plan that is not at the corner at the cell asked for', () => {
    const plan: RoomPlan = {
      ...single({ x: 10, y: 20, width: 3, height: 3 }),
      lights: [{ room: 'a', kind: 'candle', at: { x: 12, y: 22 } }],
    };
    const built = buildMapFromPlan(plan, counter());
    expect(built.lights[0]).toMatchObject({ x: 3, y: 3 });
  });

  test('has the light of a room of an even side to the top left of its middle', () => {
    const built = buildMapFromPlan(
      { ...single({ width: 4, height: 4 }), lights: [{ room: 'a', kind: 'candle', at: null }] },
      counter(),
    );
    expect(built.lights[0]).toMatchObject({ x: 2, y: 2 });
  });
});

test('every kind of light a plan may ask for has a preset', () => {
  for (const kind of LIGHT_KINDS) {
    expect(LIGHT_PRESETS.map((preset) => preset.id)).toContain(kind);
  }
});

test('the longest name of a plan is the longest name of a map', () => {
  expect(PLAN_LIMITS.mapName).toBe(MAP_NAME_MAX_LENGTH);
});

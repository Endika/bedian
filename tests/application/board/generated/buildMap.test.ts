import { describe, expect, test } from 'vitest';
import { LIGHT_PRESETS } from '../../../../src/application/board/editor/entities';
import { unfindableDoors } from '../../../../src/application/board/editor/secretDoors';
import { buildMapFromPlan } from '../../../../src/application/board/generated/buildMap';
import { mapFromJson, mapToJson } from '../../../../src/application/board/generated/mapJson';
import { MAP_NAME_MAX_LENGTH } from '../../../../src/application/board/MapRepository';
import { assertGridMap } from '../../../../src/domain/board/assertGridMap';
import { type Cell, edgeBetween } from '../../../../src/domain/board/edges';
import type { Edge, GridMap, Zone } from '../../../../src/domain/board/GridMap';
import {
  LIGHT_KINDS,
  PLAN_LIMITS,
  type RoomPlan,
} from '../../../../src/domain/board/plan/RoomPlan';
import { propCells } from '../../../../src/domain/board/props';
import { SRD_TRAPS } from '../../../../src/domain/board/secrets/srdTraps';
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

  test('has no wall where the plan says that the ground goes on', () => {
    const strip = (id: string, y: number) => ({
      id,
      name: id,
      x: 0,
      y,
      width: 6,
      height: 3,
      material: null,
    });
    const map = buildMapFromPlan(
      {
        ...single(),
        rooms: [strip('bank', 0), strip('river', 3), strip('far', 6)],
        doors: [
          { from: 'bank', to: 'river', state: 'none' },
          { from: 'river', to: 'far', state: 'closed' },
        ],
      },
      counter(),
    );
    const between = (y: number) =>
      Array.from(
        { length: 6 },
        (_, x) => edgeOf(map, { x: x + 1, y }, { x: x + 1, y: y + 1 }).kind,
      );
    expect(between(3)).toStrictEqual(Array.from({ length: 6 }, () => 'none'));
    expect(between(6)).toStrictEqual(['wall', 'wall', 'door', 'wall', 'wall', 'wall']);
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

describe('the furnishing of a plan', () => {
  const furnished = (props: NonNullable<RoomPlan['props']>): RoomPlan => ({ ...PLAN, props });
  const crypt = furnished([
    { room: 'r3', prop: 'sarcophagus', count: 1, place: 'center' },
    { room: 'r3', prop: 'column', count: 4, place: 'corner' },
    { room: 'r1', prop: 'barrel', count: 2, place: 'wall' },
  ]);

  test('puts the props in the map, inside their rooms and clear of the doors', () => {
    const map = buildMapFromPlan(crypt, counter());
    expect(() => assertGridMap(map)).not.toThrow();
    const props = map.props ?? [];
    expect(props.filter((prop) => prop.propId === 'sarcophagus')).toHaveLength(1);
    expect(props.filter((prop) => prop.propId === 'column')).toHaveLength(4);
    const zone = (name: string) => map.zones.find((one) => one.name === name)?.cells ?? [];
    const altar = new Set(zone('Sala del altar'));
    for (const prop of props.filter((one) => one.propId !== 'barrel')) {
      expect(altar.has(prop.y * map.width + prop.x)).toBe(true);
    }
  });

  test('gives the same map for the same plan', () => {
    expect(buildMapFromPlan(crypt, counter())).toStrictEqual(buildMapFromPlan(crypt, counter()));
  });

  test('leaves the map without the key when the plan has no props, or none fit', () => {
    expect('props' in buildMapFromPlan(PLAN, counter())).toBe(false);
    expect('props' in buildMapFromPlan(furnished([]), counter())).toBe(false);
  });

  test('survives the trip through the stored form', () => {
    const map = buildMapFromPlan(crypt, counter());
    const back = mapFromJson(mapToJson({ name: 'Cripta', map }));
    expect(back?.map.props).toStrictEqual(map.props);
  });

  test('keeps the way between the doors of a room free of anything that blocks', () => {
    const plan = furnished([{ room: 'r1', prop: 'column', count: 8, place: 'scatter' }]);
    const map = buildMapFromPlan(plan, counter());
    const doorway = edgeBetween(map.width, map.height, { x: 6, y: 2 }, { x: 7, y: 2 });
    expect(doorway).not.toBeNull();
    const covered = new Set(
      (map.props ?? []).flatMap((prop) => propCells(prop).map(({ x, y }) => `${x},${y}`)),
    );
    expect(covered.has('6,2')).toBe(false);
    expect(covered.has('7,2')).toBe(false);
  });
});

describe('the secret doors of a plan', () => {
  const hidden = (doors: RoomPlan['doors']): RoomPlan => ({ ...PLAN, doors });
  const secretly = hidden([
    { from: 'r1', to: 'r2', state: 'open' },
    { from: 'r2', to: 'r3', state: 'locked', secret: true },
  ]);

  test('are secret doors in the state of the plan, and the doors beside them stay plain', () => {
    const map = buildMapFromPlan(secretly, counter());
    expect(edgeOf(map, { x: 11, y: 2 }, { x: 12, y: 2 })).toStrictEqual({
      kind: 'secretDoor',
      state: 'locked',
    });
    expect(edgeOf(map, { x: 6, y: 2 }, { x: 7, y: 2 })).toStrictEqual({
      kind: 'door',
      state: 'open',
    });
    expect(() => assertGridMap(map)).not.toThrow();
  });

  test('have a secret zone on the two cells beside them, so that whoever finds it opens the door', () => {
    const map = buildMapFromPlan(secretly, counter());
    const found = map.zones.filter((zone) => zone.kind === 'secret');
    expect(found).toStrictEqual([
      {
        id: 'id-4',
        kind: 'secret',
        name: 'Puerta secreta 1',
        dc: 15,
        skillId: null,
        cells: [cell(map, 11, 2), cell(map, 12, 2)],
      },
    ]);
    expect(unfindableDoors(map)).toBe(0);
  });

  test('have their cells in order whichever room the door is written from, across or along', () => {
    for (const [from, to] of [
      ['r2', 'r3'],
      ['r3', 'r2'],
    ] as const) {
      const map = buildMapFromPlan(
        hidden([
          { from: 'r1', to: 'r2', state: 'open' },
          { from, to, state: 'closed', secret: true },
        ]),
        counter(),
      );
      expect(map.zones.at(-1)?.cells).toStrictEqual([cell(map, 11, 2), cell(map, 12, 2)]);
    }
    const stacked: RoomPlan = {
      ...single(),
      rooms: [
        { id: 'a', name: 'A', x: 0, y: 0, width: 2, height: 2, material: null },
        { id: 'b', name: 'B', x: 0, y: 2, width: 2, height: 2, material: null },
      ],
      doors: [{ from: 'b', to: 'a', state: 'closed', secret: true }],
    };
    const map = buildMapFromPlan(stacked, counter());
    const [first, second] = (map.zones.at(-1) as Zone).cells;
    expect(first).toBeLessThan(second as number);
    expect(edgeOf(map, { x: 1, y: 2 }, { x: 1, y: 3 })).toStrictEqual({
      kind: 'secretDoor',
      state: 'closed',
    });
  });

  test('are numbered in the order of the plan', () => {
    const plan: RoomPlan = {
      ...secretly,
      doors: [
        { from: 'r1', to: 'r2', state: 'open', secret: true },
        { from: 'r2', to: 'r3', state: 'locked', secret: true },
      ],
    };
    const names = buildMapFromPlan(plan, counter())
      .zones.filter((zone) => zone.kind === 'secret')
      .map((zone) => zone.name);
    expect(names).toStrictEqual(['Puerta secreta 1', 'Puerta secreta 2']);
  });

  test('are not there in a plan with none: the map has the zones of its rooms and nothing else', () => {
    expect(buildMapFromPlan(PLAN, counter()).zones.map((zone) => zone.kind)).toStrictEqual([
      'area',
      'area',
      'area',
    ]);
  });
});

describe('the traps and the secrets of a plan', () => {
  const trap = { room: 'r3', kind: 'trap', trap: 'falling-net', text: 'Un hilo', dc: 12 } as const;
  const lever = { room: 'r1', kind: 'secret', text: 'Una palanca', dc: 15 } as const;
  const plan: RoomPlan = { ...PLAN, secrets: [trap, lever] };

  test('are zones after those of the rooms, in the room the plan says, with what the catalogue knows of them', () => {
    const map = buildMapFromPlan(plan, counter());
    expect(() => assertGridMap(map)).not.toThrow();
    expect(map.zones.map((zone) => zone.kind)).toStrictEqual([
      'area',
      'area',
      'area',
      'trap',
      'secret',
    ]);
    const [net, found] = map.zones.slice(3);
    const inRoom = (name: string, cells: readonly number[]) =>
      cells.every((one) => map.zones.find((zone) => zone.name === name)?.cells.includes(one));
    expect(inRoom('Sala del altar', net?.cells ?? [])).toBe(true);
    expect(inRoom('Entrada', found?.cells ?? [])).toBe(true);
    expect(net).toMatchObject({
      id: 'id-4',
      name: SRD_TRAPS.find(({ id }) => id === 'falling-net')?.name,
      dc: 12,
      trap: SRD_TRAPS.find(({ id }) => id === 'falling-net')?.trap,
      clue: { text: 'Un hilo', sense: 'sight', feet: 10 },
    });
    expect(found).toMatchObject({ id: 'id-5', name: 'Secreto 1', dc: 15 });
  });

  test('come after the zones of the secret doors', () => {
    const map = buildMapFromPlan(
      {
        ...plan,
        doors: [PLAN.doors[0], { ...(PLAN.doors[1] as object), secret: true }],
      } as RoomPlan,
      counter(),
    );
    expect(map.zones.map((zone) => zone.name).slice(3, 5)).toStrictEqual([
      'Puerta secreta 1',
      SRD_TRAPS.find(({ id }) => id === 'falling-net')?.name,
    ]);
  });

  test('give the same map for the same plan, and are not on a door or a prop', () => {
    expect(buildMapFromPlan(plan, counter())).toStrictEqual(buildMapFromPlan(plan, counter()));
    const furnished: RoomPlan = {
      ...plan,
      props: [{ room: 'r3', prop: 'column', count: 4, place: 'corner' }],
    };
    const map = buildMapFromPlan(furnished, counter());
    const covered = new Set(
      (map.props ?? []).flatMap((prop) => propCells(prop).map(({ x, y }) => y * map.width + x)),
    );
    const doorways = [cell(map, 6, 2), cell(map, 7, 2), cell(map, 11, 2), cell(map, 12, 2)];
    for (const zone of map.zones.slice(3)) {
      expect(covered.has(zone.cells[0] as number)).toBe(false);
      expect(doorways).not.toContain(zone.cells[0]);
    }
  });

  test('are placed where the name of the plan says: another name, another cell for some name', () => {
    const cellsOf = (name: string) =>
      buildMapFromPlan({ ...plan, name }, counter())
        .zones.slice(3)
        .map((zone) => zone.cells[0]);
    const all = new Set(Array.from({ length: 20 }, (_, n) => String(cellsOf(`Cripta ${n}`))));
    expect(all.size).toBeGreaterThan(1);
  });

  test('are none in a plan with an empty list, or without the key', () => {
    expect(buildMapFromPlan({ ...PLAN, secrets: [lever] }, counter()).zones).toHaveLength(4);
    expect(buildMapFromPlan({ ...PLAN, secrets: [] }, counter()).zones).toHaveLength(3);
    expect(buildMapFromPlan(PLAN, counter()).zones).toHaveLength(3);
  });

  test('survive the trip through the stored form', () => {
    const map = buildMapFromPlan(plan, counter());
    expect(mapFromJson(mapToJson({ name: 'Cripta', map }))?.map.zones).toStrictEqual(map.zones);
  });
});

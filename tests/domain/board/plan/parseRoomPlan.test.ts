import { describe, expect, test } from 'vitest';
import { parseRoomPlan } from '../../../../src/domain/board/plan/parseRoomPlan';
import { PLAN_LIMITS } from '../../../../src/domain/board/plan/RoomPlan';
import { PLAN, RAW_PLAN, rawWith } from './planFixtures';

const room = (id: string, x: number, y: number, width = 2, height = 2) => ({
  id,
  name: `Sala ${id}`,
  x,
  y,
  width,
  height,
});

const issuesOf = (raw: unknown) => {
  const result = parseRoomPlan(raw);
  if (result.ok) throw new Error('the plan was accepted');
  return result.issues;
};

describe('the material of a room', () => {
  const planWith = (rooms: object[]) => parseRoomPlan(rawWith({ rooms, doors: [], lights: [] }));
  const materialsOf = (rooms: object[]) => {
    const result = planWith(rooms);
    if (!result.ok) throw new Error('the plan was refused');
    return result.plan.rooms.map((one) => one.material);
  };

  test('is the one the model chose, when a room may have it', () => {
    expect(materialsOf([{ ...room('a', 0, 0), material: 'grass' }])).toStrictEqual(['grass']);
    expect(materialsOf([{ ...room('a', 0, 0), material: 'shallow' }])).toStrictEqual(['shallow']);
  });

  test('is guessed from the name of the room when the model leaves it out', () => {
    expect(materialsOf([{ ...room('a', 0, 0), name: 'Cueva del oso' }])).toStrictEqual(['cave']);
    expect(materialsOf([{ ...room('a', 0, 0), name: 'Sala' }])).toStrictEqual([null]);
  });

  test('is guessed too when the one written is not one a room may have, instead of refusing the plan', () => {
    for (const material of ['lava', 'deep', 'platinum', 7, null, {}, '']) {
      expect(
        materialsOf([{ ...room('a', 0, 0), name: 'Taberna', material }]),
        String(material),
      ).toStrictEqual(['wood']);
    }
    expect(materialsOf([{ ...room('a', 0, 0), name: 'Sala', material: 'lava' }])).toStrictEqual([
      null,
    ]);
  });

  test('a room whose name is wrong and that has no material is refused for the name alone', () => {
    expect(issuesOf(rawWith({ rooms: [{ ...room('a', 0, 0), name: '' }] }))).toContainEqual({
      path: 'rooms[0].name',
      reason: 'invalid_name',
    });
  });

  test('is not asked of a room whose name is wrong, which is refused for the name', () => {
    expect(
      issuesOf(rawWith({ rooms: [{ ...room('a', 0, 0), name: '', material: 'grass' }] })),
    ).toContainEqual({ path: 'rooms[0].name', reason: 'invalid_name' });
  });
});

describe('a plan that is valid', () => {
  test('is read as it is, with the lights without a cell in the middle of their room', () => {
    expect(parseRoomPlan(RAW_PLAN)).toStrictEqual({
      ok: true,
      plan: PLAN,
      warnings: [],
    });
  });

  test('has the light dim, the doors closed and no lights or doors when it leaves them out', () => {
    const { doors, lights, ambientLight, ...rest } = RAW_PLAN;
    const raw = {
      ...rest,
      rooms: [room('a', 0, 0), room('b', 2, 0)],
      doors: [{ from: 'a', to: 'b' }],
    };
    expect(parseRoomPlan(raw)).toStrictEqual({
      ok: true,
      plan: {
        name: RAW_PLAN.name,
        ambientLight: 'dim',
        rooms: raw.rooms.map((one) => ({ ...one, material: null })),
        doors: [{ from: 'a', to: 'b', state: 'closed' }],
        lights: [],
      },
      warnings: [],
    });
    expect(parseRoomPlan({ ...rest, rooms: [room('a', 0, 0)] })).toMatchObject({
      ok: true,
      plan: { doors: [], lights: [] },
    });
  });

  test('has the name without the spaces around it', () => {
    expect(parseRoomPlan(rawWith({ name: '  Cripta  ' }))).toMatchObject({
      ok: true,
      plan: { name: 'Cripta' },
    });
  });

  test('may be a single room', () => {
    expect(
      parseRoomPlan(rawWith({ rooms: [room('a', 0, 0)], doors: [], lights: [] })),
    ).toMatchObject({
      ok: true,
    });
  });

  test('may be as wide as a map can take with its margin', () => {
    const rooms = [room('a', 0, 0, PLAN_LIMITS.roomSide, 1), room('b', 30, 0, 28, 1)];
    expect(parseRoomPlan(rawWith({ rooms, doors: [{ from: 'a', to: 'b' }], lights: [] })).ok).toBe(
      true,
    );
  });

  test('may hold the most rooms, doors and lights', () => {
    const rooms = Array.from({ length: PLAN_LIMITS.rooms }, (_, index) =>
      room(`r${index}`, index * 2, 0),
    );
    const doors = rooms
      .slice(1)
      .map((next, index) => ({ from: (rooms[index] as { id: string }).id, to: next.id }));
    const lights = Array.from({ length: PLAN_LIMITS.lights }, () => ({
      room: 'r0',
      kind: 'candle',
    }));
    expect(parseRoomPlan(rawWith({ rooms, doors, lights })).ok).toBe(true);
  });
});

describe('a plan that is not an object', () => {
  test.each([null, 'plan', 3, [], undefined])('is refused: %j', (raw) => {
    expect(issuesOf(raw)).toStrictEqual([{ path: '', reason: 'expected_an_object' }]);
  });
});

describe('the name and the light', () => {
  test.each([
    ['missing', undefined],
    ['not text', 4],
    ['blank', '   '],
    ['with a new line', 'Cripta\nsecreta'],
    ['too long', 'x'.repeat(PLAN_LIMITS.mapName + 1)],
  ])('a name that is %s is refused', (_, name) => {
    expect(issuesOf(rawWith({ name }))).toStrictEqual([{ path: 'name', reason: 'invalid_name' }]);
  });

  test('a name of the longest length, counted in characters, is accepted', () => {
    expect(parseRoomPlan(rawWith({ name: '🐉'.repeat(PLAN_LIMITS.mapName) })).ok).toBe(true);
  });

  test('a light that is not one of the three is refused', () => {
    expect(issuesOf(rawWith({ ambientLight: 'pitch' }))).toStrictEqual([
      { path: 'ambientLight', reason: 'invalid_light' },
    ]);
  });

  test.each(['dark', 'dim', 'bright'])('the light %s is accepted', (ambientLight) => {
    expect(parseRoomPlan(rawWith({ ambientLight }))).toMatchObject({
      ok: true,
      plan: { ambientLight },
    });
  });
});

describe('the rooms', () => {
  test.each([
    ['missing', undefined],
    ['not a list', {}],
    ['empty', []],
    [
      'too many',
      Array.from({ length: PLAN_LIMITS.rooms + 1 }, (_, index) => room(`r${index}`, index * 2, 0)),
    ],
  ])('a list of rooms that is %s is refused', (_, rooms) => {
    expect(issuesOf(rawWith({ rooms }))).toStrictEqual([
      { path: 'rooms', reason: 'expected_a_list', detail: `1 to ${PLAN_LIMITS.rooms} items` },
    ]);
  });

  test('a room that is not an object is refused, and the others are still read', () => {
    expect(issuesOf(rawWith({ rooms: ['x', room('a', 0, 0)], doors: [] }))).toStrictEqual([
      { path: 'rooms[0]', reason: 'expected_an_object' },
    ]);
  });

  test.each([
    ['without one', undefined],
    ['that is not text', 3],
    ['with a space', 'a b'],
    ['with an accent', 'sálón'],
    ['that is too long', 'a'.repeat(PLAN_LIMITS.idLength + 1)],
  ])('an id %s is refused', (_, id) => {
    expect(issuesOf(rawWith({ rooms: [{ ...room('a', 0, 0), id }] }))).toStrictEqual([
      { path: 'rooms[0].id', reason: 'invalid_id' },
    ]);
  });

  test('an id of the longest length is accepted', () => {
    const id = 'a'.repeat(PLAN_LIMITS.idLength);
    expect(
      parseRoomPlan(rawWith({ rooms: [{ ...room('a', 0, 0), id }], doors: [], lights: [] })).ok,
    ).toBe(true);
  });

  test('an id used twice is refused where it is repeated', () => {
    expect(
      issuesOf(rawWith({ rooms: [room('a', 0, 0), room('a', 3, 0)], doors: [] })),
    ).toStrictEqual([{ path: 'rooms[1].id', reason: 'repeated_id', detail: 'a' }]);
  });

  test.each([
    ['missing', undefined],
    ['blank', ' '],
    ['with a new line', 'a\nb'],
    ['too long', 'x'.repeat(PLAN_LIMITS.roomName + 1)],
  ])('a name that is %s is refused', (_, name) => {
    expect(issuesOf(rawWith({ rooms: [{ ...room('a', 0, 0), name }] }))).toStrictEqual([
      { path: 'rooms[0].name', reason: 'invalid_name' },
    ]);
  });

  test.each([
    ['x', -1, `0 to ${PLAN_LIMITS.coordinate}`],
    ['x', PLAN_LIMITS.coordinate + 1, `0 to ${PLAN_LIMITS.coordinate}`],
    ['y', 1.5, `0 to ${PLAN_LIMITS.coordinate}`],
    ['y', '2', `0 to ${PLAN_LIMITS.coordinate}`],
    ['width', 0, `1 to ${PLAN_LIMITS.roomSide}`],
    ['width', PLAN_LIMITS.roomSide + 1, `1 to ${PLAN_LIMITS.roomSide}`],
    ['height', 0, `1 to ${PLAN_LIMITS.roomSide}`],
    ['height', undefined, `1 to ${PLAN_LIMITS.roomSide}`],
  ])('a %s of %j is refused', (field, value, detail) => {
    expect(issuesOf(rawWith({ rooms: [{ ...room('a', 0, 0), [field]: value }] }))).toStrictEqual([
      { path: `rooms[0].${field}`, reason: 'out_of_range', detail },
    ]);
  });

  test('the farthest corner and the largest side are accepted', () => {
    const far = { ...room('a', PLAN_LIMITS.coordinate, 0, 1, PLAN_LIMITS.roomSide) };
    expect(parseRoomPlan(rawWith({ rooms: [far], doors: [], lights: [] })).ok).toBe(true);
  });

  test('every problem of every room is reported, and nothing else is checked', () => {
    expect(
      issuesOf(
        rawWith({
          rooms: [
            { ...room('a', 0, 0), x: -1 },
            { ...room('b', 0, 0), name: '' },
          ],
          doors: [{}],
        }),
      ),
    ).toStrictEqual([
      { path: 'rooms[0].x', reason: 'out_of_range', detail: `0 to ${PLAN_LIMITS.coordinate}` },
      { path: 'rooms[1].name', reason: 'invalid_name' },
    ]);
  });

  test('the name and the light are reported along with the rooms', () => {
    expect(
      issuesOf({ name: '', ambientLight: 'x', rooms: [] }).map((issue) => issue.path),
    ).toStrictEqual(['name', 'ambientLight', 'rooms']);
  });
});

describe('the layout', () => {
  test('is checked along with a name that is refused, but not along with a room that is', () => {
    const rooms = [room('a', 0, 0, 4, 4), room('b', 3, 3)];
    expect(issuesOf(rawWith({ name: '', rooms, doors: [], lights: [] }))).toStrictEqual([
      { path: 'name', reason: 'invalid_name' },
      { path: 'rooms[1]', reason: 'overlaps_a_room', detail: 'a' },
      { path: 'rooms[1]', reason: 'not_reachable_through_doors', detail: 'b' },
    ]);
  });

  test('a room that covers a cell of an earlier one is refused, naming that one', () => {
    expect(
      issuesOf(rawWith({ rooms: [room('a', 0, 0, 4, 4), room('b', 3, 3)], doors: [], lights: [] })),
    ).toStrictEqual([
      { path: 'rooms[1]', reason: 'overlaps_a_room', detail: 'a' },
      { path: 'rooms[1]', reason: 'not_reachable_through_doors', detail: 'b' },
    ]);
  });

  test.each([
    ['to the right', room('b', 4, 2)],
    ['below', room('b', 2, 4)],
    ['to the left', room('b', 0, 2)],
    ['above', room('b', 2, 0)],
  ])('a room that only touches another %s is not an overlap', (_, other) => {
    const rooms = [room('a', 2, 2), other];
    expect(parseRoomPlan(rawWith({ rooms, doors: [{ from: 'a', to: 'b' }], lights: [] })).ok).toBe(
      true,
    );
  });

  test.each([
    ['inside another', room('b', 3, 3, 1, 1)],
    ['around another', room('b', 1, 1, 4, 4)],
    ['past its right side', room('b', 3, 2)],
    ['past its bottom side', room('b', 2, 3)],
    ['past its left side', room('b', 1, 2)],
    ['past its top side', room('b', 2, 1)],
  ])('a room %s overlaps it', (_, other) => {
    const found = issuesOf(rawWith({ rooms: [room('a', 2, 2), other], doors: [], lights: [] }));
    expect(found[0]).toStrictEqual({ path: 'rooms[1]', reason: 'overlaps_a_room', detail: 'a' });
  });

  test('a plan wider than a map with a cell of margin is refused, and so is one that is too tall', () => {
    const wide = [room('a', 0, 0, 30, 1), room('b', 30, 0, 29, 1)];
    expect(
      issuesOf(rawWith({ rooms: wide, doors: [{ from: 'a', to: 'b' }], lights: [] })),
    ).toStrictEqual([{ path: 'rooms', reason: 'plan_too_big', detail: '58 cells at most' }]);
    const tall = [room('a', 0, 0, 1, 30), room('b', 0, 30, 1, 29)];
    expect(
      issuesOf(rawWith({ rooms: tall, doors: [{ from: 'a', to: 'b' }], lights: [] })),
    ).toStrictEqual([{ path: 'rooms', reason: 'plan_too_big', detail: '58 cells at most' }]);
  });

  test('a plan as tall as a map can take with its margin is accepted', () => {
    const rooms = [room('a', 0, 0, 1, 30), room('b', 0, 30, 1, 28)];
    expect(parseRoomPlan(rawWith({ rooms, doors: [{ from: 'a', to: 'b' }], lights: [] })).ok).toBe(
      true,
    );
  });

  test('a plan is measured from its first room, wherever it starts', () => {
    const rooms = [room('a', 30, 30, 30, 1), room('b', 60, 30, 28, 1)];
    expect(parseRoomPlan(rawWith({ rooms, doors: [{ from: 'a', to: 'b' }], lights: [] })).ok).toBe(
      true,
    );
  });
});

describe('the doors', () => {
  const twoRooms = { rooms: [room('a', 0, 0), room('b', 2, 0), room('c', 5, 0)], lights: [] };

  test.each([
    ['not a list', {}],
    ['too many', Array.from({ length: PLAN_LIMITS.doors + 1 }, () => ({ from: 'a', to: 'b' }))],
  ])('doors that are %s are refused', (_, doors) => {
    expect(issuesOf(rawWith({ ...twoRooms, doors })).at(0)).toStrictEqual({
      path: 'doors',
      reason: 'expected_a_list',
      detail: `0 to ${PLAN_LIMITS.doors} items`,
    });
  });

  test('a door that is not an object is refused', () => {
    expect(issuesOf(rawWith({ ...twoRooms, doors: [3] })).at(0)).toStrictEqual({
      path: 'doors[0]',
      reason: 'expected_an_object',
    });
  });

  test.each([
    [{ from: 'a', to: 'z' }, 'a, z'],
    [{ from: 'z', to: 'a' }, 'z, a'],
    [{ from: 'a' }, 'a, undefined'],
  ])('a door %j to a room that is not there is refused', (door, detail) => {
    expect(issuesOf(rawWith({ ...twoRooms, doors: [door] })).at(0)).toStrictEqual({
      path: 'doors[0]',
      reason: 'unknown_room',
      detail,
    });
  });

  test('a door from a room to itself is refused', () => {
    expect(issuesOf(rawWith({ ...twoRooms, doors: [{ from: 'a', to: 'a' }] })).at(0)).toStrictEqual(
      {
        path: 'doors[0]',
        reason: 'joins_a_room_to_itself',
        detail: 'a, a',
      },
    );
  });

  test('a door between rooms that share no wall is refused', () => {
    expect(issuesOf(rawWith({ ...twoRooms, doors: [{ from: 'b', to: 'c' }] })).at(0)).toStrictEqual(
      {
        path: 'doors[0]',
        reason: 'rooms_share_no_wall',
        detail: 'b, c',
      },
    );
  });

  test('a second door between the same two rooms is refused, whichever way it goes', () => {
    const doors = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'a' },
    ];
    expect(issuesOf(rawWith({ ...twoRooms, doors })).at(0)).toStrictEqual({
      path: 'doors[1]',
      reason: 'repeated_door',
      detail: 'b, a',
    });
  });

  test('a state that is not one of the three is refused', () => {
    expect(
      issuesOf(rawWith({ ...twoRooms, doors: [{ from: 'a', to: 'b', state: 'broken' }] })).at(0),
    ).toStrictEqual({
      path: 'doors[0]',
      reason: 'invalid_state',
      detail: 'a, b',
    });
  });

  test.each(['closed', 'open', 'locked'])('the state %s is accepted', (state) => {
    const doors = [{ from: 'a', to: 'b', state }];
    expect(
      parseRoomPlan(rawWith({ rooms: twoRooms.rooms.slice(0, 2), doors, lights: [] })),
    ).toMatchObject({
      ok: true,
      plan: { doors: [{ from: 'a', to: 'b', state }] },
    });
  });

  test('two pairs of ids that spell the same when joined are not the same pair', () => {
    const rooms = [room('a', 0, 0), room('bc', 2, 0), room('ab', 4, 0), room('c', 6, 0)];
    const doors = [
      { from: 'a', to: 'bc' },
      { from: 'bc', to: 'ab' },
      { from: 'ab', to: 'c' },
    ];
    expect(parseRoomPlan(rawWith({ rooms, doors, lights: [] })).ok).toBe(true);
  });

  test('a door that is refused does not count as a repeat of the next one', () => {
    const doors = [
      { from: 'a', to: 'b', state: 'broken' },
      { from: 'a', to: 'b' },
    ];
    expect(
      issuesOf(rawWith({ rooms: twoRooms.rooms.slice(0, 2), doors, lights: [] })),
    ).toHaveLength(1);
  });
});

describe('the lights', () => {
  const rooms = [room('a', 0, 0, 3, 3)];
  const plan = (lights: unknown) => rawWith({ rooms, doors: [], lights });

  test.each([
    ['not a list', {}],
    [
      'too many',
      Array.from({ length: PLAN_LIMITS.lights + 1 }, () => ({ room: 'a', kind: 'torch' })),
    ],
  ])('lights that are %s are refused', (_, lights) => {
    expect(issuesOf(plan(lights))).toStrictEqual([
      { path: 'lights', reason: 'expected_a_list', detail: `0 to ${PLAN_LIMITS.lights} items` },
    ]);
  });

  test('a light in a room that is not there is refused', () => {
    expect(issuesOf(plan([{ room: 'z', kind: 'torch' }]))).toStrictEqual([
      { path: 'lights[0]', reason: 'unknown_room', detail: 'z' },
    ]);
  });

  test('a kind that is not one of the four is refused', () => {
    expect(issuesOf(plan([{ room: 'a', kind: 'sun' }]))).toStrictEqual([
      { path: 'lights[0].kind', reason: 'invalid_kind' },
    ]);
  });

  test.each(['torch', 'lantern', 'candle', 'light-spell'])('the kind %s is accepted', (kind) => {
    expect(parseRoomPlan(plan([{ room: 'a', kind }]))).toMatchObject({
      ok: true,
      plan: { lights: [{ room: 'a', kind, at: null }] },
    });
  });

  test.each([
    ['left of its room', { x: -1, y: 0 }],
    ['right of its room', { x: 3, y: 0 }],
    ['above its room', { x: 0, y: -1 }],
    ['below its room', { x: 0, y: 3 }],
    ['with only one coordinate', { x: 1 }],
    ['with only the other coordinate', { y: 1 }],
    ['at a fraction', { x: 0.5, y: 1 }],
  ])('a light %s is refused', (_, at) => {
    expect(issuesOf(plan([{ room: 'a', kind: 'torch', ...at }]))).toStrictEqual([
      { path: 'lights[0]', reason: 'outside_its_room', detail: 'a' },
    ]);
  });

  test.each([
    [0, 0],
    [2, 2],
  ])('a light at the cell (%i, %i), the corner of its room, is accepted', (x, y) => {
    expect(parseRoomPlan(plan([{ room: 'a', kind: 'torch', x, y }]))).toMatchObject({
      ok: true,
      plan: { lights: [{ at: { x, y } }] },
    });
  });
});

describe('the way through the doors', () => {
  const rooms = [room('a', 0, 0), room('b', 2, 0), room('c', 4, 0), room('d', 6, 0)];

  test('every room must be reachable from the first, whichever way the doors are written', () => {
    const doors = [
      { from: 'c', to: 'd' },
      { from: 'b', to: 'c' },
      { from: 'b', to: 'a' },
    ];
    expect(parseRoomPlan(rawWith({ rooms, doors, lights: [] })).ok).toBe(true);
  });

  test('the rooms that cannot be reached are named, each with its place in the list', () => {
    expect(issuesOf(rawWith({ rooms, doors: [{ from: 'a', to: 'b' }], lights: [] }))).toStrictEqual(
      [
        { path: 'rooms[2]', reason: 'not_reachable_through_doors', detail: 'c' },
        { path: 'rooms[3]', reason: 'not_reachable_through_doors', detail: 'd' },
      ],
    );
  });

  test('is not worked out when a door was refused, so the problem is told once', () => {
    expect(issuesOf(rawWith({ rooms, doors: [{ from: 'a', to: 'z' }], lights: [] }))).toHaveLength(
      1,
    );
  });
});

describe('the furnishing of the rooms', () => {
  const entry = { room: 'r3', prop: 'sarcophagus', count: 1, place: 'center' };
  const parsed = (props: unknown) => parseRoomPlan(rawWith({ props }));
  const read = (props: unknown) => {
    const result = parsed(props);
    if (!result.ok) throw new Error('the plan was refused');
    return result;
  };

  test('is read as written, without the key when the plan has none', () => {
    expect(read([entry]).plan.props).toStrictEqual([entry]);
    expect(read([entry]).warnings).toStrictEqual([]);
    expect('props' in read([]).plan).toBe(false);
    expect('props' in read(undefined).plan).toBe(false);
  });

  test('puts the prop in the middle of the room when the model gives no place', () => {
    const { place, ...bare } = entry;
    expect(read([bare]).plan.props).toStrictEqual([entry]);
  });

  test.each(['center', 'wall', 'corner', 'row', 'scatter', 'door-side'])(
    'accepts the place %s',
    (place) => {
      expect(read([{ ...entry, place }]).plan.props?.[0]?.place).toBe(place);
    },
  );

  test('drops a prop that is not in the catalogue with a warning and keeps the plan', () => {
    const result = read([{ ...entry, prop: 'dragon-egg' }, entry, { ...entry, prop: 7 }]);
    expect(result.plan.props).toStrictEqual([entry]);
    expect(result.warnings).toStrictEqual([
      { path: 'props[0].prop', reason: 'unknown_prop', detail: 'dragon-egg' },
      { path: 'props[2].prop', reason: 'unknown_prop', detail: '7' },
    ]);
  });

  test('refuses a room that does not exist', () => {
    expect(issuesOf(rawWith({ props: [{ ...entry, room: 'zz' }] }))).toStrictEqual([
      { path: 'props[0]', reason: 'unknown_room', detail: 'zz' },
    ]);
  });

  test.each([0, 9, 1.5, '2', null, undefined])('refuses the count %s', (count) => {
    expect(issuesOf(rawWith({ props: [{ ...entry, count }] }))).toStrictEqual([
      { path: 'props[0].count', reason: 'out_of_range', detail: '1 to 8' },
    ]);
  });

  test('accepts the smallest and the largest count', () => {
    expect(read([{ ...entry, count: 1 }]).plan.props?.[0]?.count).toBe(1);
    expect(read([{ ...entry, count: 8 }]).plan.props?.[0]?.count).toBe(8);
  });

  test.each(['middle', 7, ''])('refuses the place %s', (place) => {
    expect(issuesOf(rawWith({ props: [{ ...entry, place }] }))).toStrictEqual([
      { path: 'props[0].place', reason: 'invalid_place' },
    ]);
  });

  test('refuses a list that is not a list, too long, or has things that are not objects', () => {
    expect(issuesOf(rawWith({ props: 'a table' }))).toStrictEqual([
      { path: 'props', reason: 'expected_a_list', detail: '0 to 60 items' },
    ]);
    expect(issuesOf(rawWith({ props: Array(61).fill(entry) }))[0]).toMatchObject({
      reason: 'expected_a_list',
    });
    expect(issuesOf(rawWith({ props: [3] }))).toStrictEqual([
      { path: 'props[0]', reason: 'expected_an_object' },
    ]);
  });

  test('allows eight entries for a room and refuses the ninth', () => {
    const entries = (n: number) => Array.from({ length: n }, () => entry);
    expect(read(entries(8)).plan.props).toHaveLength(8);
    expect(issuesOf(rawWith({ props: entries(9) }))).toStrictEqual([
      { path: 'props[8]', reason: 'too_many_props_in_a_room', detail: 'r3' },
    ]);
    expect(read([...entries(8), { ...entry, room: 'r1' }]).plan.props).toHaveLength(9);
  });

  test('reports every problem, together with those of the rest of the plan', () => {
    const issues = issuesOf(
      rawWith({ lights: [{ room: 'z', kind: 'torch' }], props: [{ ...entry, room: 'zz' }] }),
    );
    expect(issues.map((issue) => issue.path)).toStrictEqual(['lights[0]', 'props[0]']);
  });

  test('allows sixty entries in all and refuses sixty-one', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const plan = (count: number) =>
      parseRoomPlan({
        name: 'Fila',
        rooms: ids.map((id, n) => room(id, n * 2, 0)),
        doors: ids.slice(1).map((id, n) => ({ from: ids[n], to: id })),
        props: Array.from({ length: count }, (_, n) => ({
          ...entry,
          room: ids[Math.floor(n / 8)],
        })),
      });
    expect(plan(60).ok).toBe(true);
    expect(plan(61).ok).toBe(false);
  });
});

describe('the secret doors', () => {
  const rooms = [room('a', 0, 0), room('b', 2, 0), room('c', 4, 0)];
  const asked = { secrets: true };
  const read = (doors: unknown[], options: { secrets?: boolean } = asked) => {
    const result = parseRoomPlan(rawWith({ rooms, doors, lights: [] }), options);
    if (!result.ok) throw new Error('the plan was refused');
    return result.plan.doors;
  };

  test('are written with `secret` only when the plan was asked for secrets and the door says so', () => {
    const loop = [room('a', 0, 0), room('b', 2, 0), room('c', 0, 2, 4, 2)];
    const doors = [
      { from: 'a', to: 'b', state: 'locked', secret: true },
      { from: 'a', to: 'c', secret: false },
      { from: 'b', to: 'c' },
    ];
    const result = parseRoomPlan(rawWith({ rooms: loop, doors, lights: [] }), asked);
    expect(result.ok && result.plan.doors).toStrictEqual([
      { from: 'a', to: 'b', state: 'locked', secret: true },
      { from: 'a', to: 'c', state: 'closed' },
      { from: 'b', to: 'c', state: 'closed' },
    ]);
  });

  test('count as a plain door when anything but true is written', () => {
    for (const secret of ['true', 1, null, {}]) {
      expect(
        read([
          { from: 'a', to: 'b' },
          { from: 'b', to: 'c', secret },
        ])[1],
      ).toStrictEqual({
        from: 'b',
        to: 'c',
        state: 'closed',
      });
    }
  });

  test('are plain doors when the plan was not asked for secrets, whatever the model wrote', () => {
    const doors = [
      { from: 'a', to: 'b', secret: true },
      { from: 'b', to: 'c', secret: true },
    ];
    const plain = [
      { from: 'a', to: 'b', state: 'closed' },
      { from: 'b', to: 'c', state: 'closed' },
    ];
    expect(read(doors, {})).toStrictEqual(plain);
    expect(read(doors, { secrets: false })).toStrictEqual(plain);
    const result = parseRoomPlan(rawWith({ rooms, doors, lights: [] }));
    expect(result.ok && result.plan.doors).toStrictEqual(plain);
  });

  test('never count as a way in: every room must be reachable without them', () => {
    const doors = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c', secret: true },
    ];
    const result = parseRoomPlan(rawWith({ rooms, doors, lights: [] }), asked);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.issues).toStrictEqual([
      { path: 'rooms[2]', reason: 'not_reachable_through_doors', detail: 'c' },
    ]);
  });

  test('may be where a second way already leads, whichever the order', () => {
    const loop = [room('a', 0, 0), room('b', 2, 0), room('c', 0, 2, 4, 2)];
    for (const doors of [
      [
        { from: 'a', to: 'b', secret: true },
        { from: 'a', to: 'c' },
        { from: 'b', to: 'c' },
      ],
      [
        { from: 'b', to: 'c' },
        { from: 'a', to: 'c' },
        { from: 'a', to: 'b', secret: true },
      ],
    ]) {
      expect(parseRoomPlan(rawWith({ rooms: loop, doors, lights: [] }), asked).ok).toBe(true);
    }
  });
});

describe('the traps and the secrets', () => {
  const entry = { room: 'r3', kind: 'trap', trap: 'falling-net', text: 'Un hilo tenso', dc: 12 };
  const asked = { secrets: true };
  const parsed = (secrets: unknown, options: { secrets?: boolean } = asked) =>
    parseRoomPlan(rawWith({ secrets }), options);
  const read = (secrets: unknown) => {
    const result = parsed(secrets);
    if (!result.ok) throw new Error('the plan was refused');
    return result;
  };
  const refused = (secrets: unknown) => {
    const result = parsed(secrets);
    if (result.ok) throw new Error('the plan was accepted');
    return result.issues;
  };

  test('are read as written, without the key when the plan has none', () => {
    expect(read([entry]).plan.secrets).toStrictEqual([entry]);
    expect(read([entry]).warnings).toStrictEqual([]);
    expect('secrets' in read([]).plan).toBe(false);
    expect('secrets' in read(undefined).plan).toBe(false);
  });

  test('are left out, with no word about them, when the plan was not asked for them', () => {
    const raw = rawWith({ secrets: [entry, { room: 'zz' }, 7] });
    for (const result of [
      parseRoomPlan(raw),
      parseRoomPlan(raw, {}),
      parseRoomPlan(raw, { secrets: false }),
    ]) {
      if (!result.ok) throw new Error('the plan was refused');
      expect('secrets' in result.plan).toBe(false);
      expect(result.warnings).toStrictEqual([]);
    }
  });

  test('a secret that is not a trap has no trap, even if the model wrote one', () => {
    const secret = { room: 'r1', kind: 'secret', text: 'Una palanca', dc: 15 };
    expect(read([secret]).plan.secrets).toStrictEqual([secret]);
    expect(read([{ ...secret, trap: 'falling-net' }]).plan.secrets).toStrictEqual([secret]);
  });

  test.each(['collapsing-roof', 'falling-net', 'fire-casting-statue'])(
    'accepts the trap %s of the catalogue',
    (trap) => {
      expect(read([{ ...entry, trap }]).plan.secrets?.[0]?.trap).toBe(trap);
    },
  );

  test('drops a trap that is not in the catalogue, or none at all, with a warning and keeps the plan', () => {
    const { trap, ...bare } = entry;
    const result = read([{ ...entry, trap: 'pit-of-doom' }, entry, bare, { ...entry, trap: 7 }]);
    expect(result.plan.secrets).toStrictEqual([entry]);
    expect(result.warnings).toStrictEqual([
      { path: 'secrets[0].trap', reason: 'unknown_trap', detail: 'pit-of-doom' },
      { path: 'secrets[2].trap', reason: 'unknown_trap', detail: 'undefined' },
      { path: 'secrets[3].trap', reason: 'unknown_trap', detail: '7' },
    ]);
  });

  test('has nothing left when every entry was dropped, and so no key', () => {
    expect('secrets' in read([{ ...entry, trap: 'pit-of-doom' }]).plan).toBe(false);
  });

  test('refuses a room that does not exist', () => {
    expect(refused([{ ...entry, room: 'zz' }])).toStrictEqual([
      { path: 'secrets[0]', reason: 'unknown_room', detail: 'zz' },
    ]);
  });

  test.each(['hidden', 7, null, undefined, 'Trap'])('refuses the kind %s', (kind) => {
    expect(refused([{ ...entry, kind }])).toStrictEqual([
      { path: 'secrets[0].kind', reason: 'invalid_kind' },
    ]);
  });

  test.each([0, 31, 1.5, '12', null, undefined, Number.NaN])('refuses the dc %s', (dc) => {
    expect(refused([{ ...entry, dc }])).toStrictEqual([
      { path: 'secrets[0].dc', reason: 'out_of_range', detail: '1 to 30' },
    ]);
  });

  test('accepts the lowest and the highest dc', () => {
    expect(read([{ ...entry, dc: 1 }]).plan.secrets?.[0]?.dc).toBe(1);
    expect(read([{ ...entry, dc: 30 }]).plan.secrets?.[0]?.dc).toBe(30);
  });

  test.each(['', '   ', 7, null, undefined, 'a\nb', 'x'.repeat(161)])(
    'refuses the text %j',
    (text) => {
      expect(refused([{ ...entry, text }])).toStrictEqual([
        { path: 'secrets[0].text', reason: 'invalid_text' },
      ]);
    },
  );

  test('accepts a text of 160 characters and trims the spaces around it', () => {
    expect(read([{ ...entry, text: 'x'.repeat(160) }]).plan.secrets?.[0]?.text).toHaveLength(160);
    expect(read([{ ...entry, text: '  Un hilo  ' }]).plan.secrets?.[0]?.text).toBe('Un hilo');
  });

  test('refuses a list that is not a list, too long, or has things that are not objects', () => {
    expect(refused('a trap')).toStrictEqual([
      { path: 'secrets', reason: 'expected_a_list', detail: '0 to 6 items' },
    ]);
    expect(refused(Array(7).fill(entry))[0]).toMatchObject({ reason: 'expected_a_list' });
    expect(refused([3])).toStrictEqual([{ path: 'secrets[0]', reason: 'expected_an_object' }]);
  });

  test('allows six and refuses the seventh', () => {
    expect(read(Array(6).fill(entry)).plan.secrets).toHaveLength(6);
  });

  test('reports every problem of an entry and of the rest of the plan', () => {
    const issues = refused([{ room: 'zz', kind: 'x', dc: 0, text: '' }]);
    expect(issues.map((issue) => issue.path)).toStrictEqual(['secrets[0]']);
    const both = parseRoomPlan(
      rawWith({ lights: [{ room: 'z', kind: 'torch' }], secrets: [{ ...entry, dc: 0 }] }),
      asked,
    );
    expect(!both.ok && both.issues.map((issue) => issue.path)).toStrictEqual([
      'lights[0]',
      'secrets[0].dc',
    ]);
  });
});

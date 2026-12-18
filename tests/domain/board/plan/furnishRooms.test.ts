import { describe, expect, test } from 'vitest';
import { MAX_PROPS } from '../../../../src/domain/board/GridMap';
import {
  type FurnishInput,
  furnishRooms,
  seedOf,
} from '../../../../src/domain/board/plan/furnishRooms';
import type { PlanProp, PlanRoom, PropPlace } from '../../../../src/domain/board/plan/RoomPlan';
import { propById } from '../../../../src/domain/board/propCatalog';
import { propBox, propCells } from '../../../../src/domain/board/props';

const room = (id: string, x: number, y: number, width: number, height: number): PlanRoom => ({
  id,
  name: id,
  x,
  y,
  width,
  height,
  material: null,
});

const entry = (prop: string, place: PropPlace = 'center', count = 1, roomId = 'a'): PlanProp => ({
  room: roomId,
  prop,
  count,
  place,
});

const ids = () => {
  let n = 0;
  return () => `p${++n}`;
};

const furnish = (input: Partial<FurnishInput> & Pick<FurnishInput, 'props'>, seed = 1) =>
  furnishRooms({ rooms: [room('a', 0, 0, 7, 5)], doorCells: [], ...input }, seed, ids());

const spots = (result: ReturnType<typeof furnish>) =>
  result.props.map(({ x, y, rotation }) => `${x},${y}/${rotation}`);

const cellsOf = (result: ReturnType<typeof furnish>) =>
  result.props.flatMap((prop) => propCells(prop).map(({ x, y }) => `${x},${y}`));

describe('seedOf', () => {
  test('is the same for the same text and differs for another', () => {
    expect(seedOf('Cripta')).toBe(seedOf('Cripta'));
    expect(seedOf('Cripta')).not.toBe(seedOf('Cripto'));
    expect(seedOf('')).toBe(2166136261);
    expect(Number.isInteger(seedOf('x'))).toBe(true);
  });
});

describe('center', () => {
  test('puts the first prop in the middle of the room, along its longer side', () => {
    const { props } = furnish({ props: [entry('sarcophagus')] });
    expect(props).toStrictEqual([{ id: 'p1', propId: 'sarcophagus', x: 2, y: 2, rotation: 90 }]);
  });

  test('the sarcophagus lies along the longer side', () => {
    const wide = furnish({ props: [entry('table')] }).props[0];
    expect(wide?.rotation).toBe(0);
    expect(furnish({ props: [entry('sarcophagus')] }).props[0]?.rotation).toBe(90);
    expect(
      furnish({ rooms: [room('a', 0, 0, 3, 9)], props: [entry('sarcophagus')] }).props[0]?.rotation,
    ).toBe(0);
    const tall = furnish({ rooms: [room('a', 0, 0, 3, 9)], props: [entry('table')] }).props[0];
    expect(tall?.rotation).toBe(90);
  });

  test('spreads several props with a gap between them while there is room', () => {
    const { props } = furnish({ props: [entry('chair', 'center', 3)] });
    expect(props).toHaveLength(3);
    const boxes = props.map((prop) => propBox(prop) as NonNullable<ReturnType<typeof propBox>>);
    for (const a of boxes) {
      for (const b of boxes) {
        if (a === b) continue;
        expect(Math.abs(a.x - b.x) > 1 || Math.abs(a.y - b.y) > 1).toBe(true);
      }
    }
  });

  test('crowds them together when there is no room to spread', () => {
    const { props, shortfalls } = furnish({
      rooms: [room('a', 0, 0, 3, 1)],
      props: [entry('chair', 'center', 3)],
    });
    expect(props).toHaveLength(3);
    expect(shortfalls).toStrictEqual([]);
  });
});

describe('wall', () => {
  test('puts props against a wall with their long side along it', () => {
    const { props } = furnish({ props: [entry('bookshelf', 'wall', 6)] });
    expect(props).toHaveLength(6);
    for (const prop of props) {
      const box = propBox(prop) as NonNullable<ReturnType<typeof propBox>>;
      const top = box.y === 0 || box.y + box.height === 5;
      const side = box.x === 0 || box.x + box.width === 7;
      expect(top || side).toBe(true);
      if (top && !side) expect(box.width).toBeGreaterThanOrEqual(box.height);
      if (side && !top) expect(box.height).toBeGreaterThanOrEqual(box.width);
    }
  });

  test('spreads them round the room, the second far from the first', () => {
    const { props } = furnish({ props: [entry('barrel', 'wall', 2)] });
    const [a, b] = props;
    const apart = Math.abs((a?.x ?? 0) - (b?.x ?? 0)) + Math.abs((a?.y ?? 0) - (b?.y ?? 0));
    expect(apart).toBeGreaterThanOrEqual(8);
  });
});

describe('corner', () => {
  test('puts each prop in a different corner and omits the fifth', () => {
    const { props, shortfalls } = furnish({ props: [entry('column', 'corner', 5)] });
    expect(props).toHaveLength(4);
    expect(props.map(({ x, y }) => `${x},${y}`).sort()).toStrictEqual(['0,0', '0,4', '6,0', '6,4']);
    expect(shortfalls).toStrictEqual([{ room: 'a', prop: 'column', wanted: 5, placed: 4 }]);
  });
});

describe('row', () => {
  test('lays props side by side along the longer axis of a wide room', () => {
    const { props } = furnish({ props: [entry('bench', 'row', 3)] });
    expect(props.map(({ x, y, rotation }) => [x, y, rotation])).toStrictEqual([
      [0, 2, 0],
      [2, 2, 0],
      [4, 2, 0],
    ]);
  });

  test('lays them down the longer axis of a tall room', () => {
    const { props } = furnish({
      rooms: [room('a', 0, 0, 3, 7)],
      props: [entry('bench', 'row', 3)],
    });
    expect(props.map(({ x, y, rotation }) => [x, y, rotation])).toStrictEqual([
      [1, 0, 90],
      [1, 2, 90],
      [1, 4, 90],
    ]);
  });
});

describe('door-side', () => {
  test('lies next to the door', () => {
    const { props } = furnish({
      doorCells: [{ x: 6, y: 0 }],
      props: [entry('barrel', 'door-side')],
    });
    const box = propBox(props[0] as NonNullable<(typeof props)[number]>) as NonNullable<
      ReturnType<typeof propBox>
    >;
    expect(Math.abs(box.x - 6) + Math.abs(box.y - 0)).toBeLessThanOrEqual(2);
    expect(cellsOf({ props, shortfalls: [] })).not.toContain('6,0');
  });
});

describe('scatter', () => {
  test('is the same for the same seed and changes with another', () => {
    const run = (seed: number) => furnish({ props: [entry('crate', 'scatter', 4)] }, seed).props;
    expect(run(7)).toStrictEqual(run(7));
    expect(run(7)).not.toStrictEqual(run(8));
  });

  test('never covers a cell twice', () => {
    const cells = cellsOf(
      furnish({ props: [entry('crate', 'scatter', 8), entry('table', 'scatter', 8)] }),
    );
    expect(new Set(cells).size).toBe(cells.length);
  });
});

describe('the doors', () => {
  const doors = [
    { x: 0, y: 2 },
    { x: 6, y: 2 },
  ];

  test('are never covered, nor the way between them, by anything that blocks', () => {
    const { props } = furnish({
      doorCells: doors,
      props: [
        entry('column', 'scatter', 8),
        entry('sarcophagus', 'center', 2),
        entry('table', 'wall', 4),
      ],
    });
    const cells = new Set(cellsOf({ props, shortfalls: [] }));
    for (let x = 0; x <= 6; x++) expect(cells.has(`${x},2`)).toBe(false);
    expect(props.length).toBeGreaterThan(5);
  });

  test('may be crossed by props that do not block, a cobweb or a rug', () => {
    const { props } = furnish({
      rooms: [room('a', 0, 0, 7, 1)],
      doorCells: [
        { x: 0, y: 0 },
        { x: 6, y: 0 },
      ],
      props: [entry('cobweb', 'row', 7)],
    });
    expect(props).toHaveLength(7);
  });

  test('of another room do not matter', () => {
    const { props } = furnish({
      doorCells: [{ x: 30, y: 30 }],
      props: [entry('sarcophagus')],
    });
    expect(props).toHaveLength(1);
  });

  test('a lone door only keeps clear the cell beside it', () => {
    const { props } = furnish({
      rooms: [room('a', 0, 0, 3, 1)],
      doorCells: [{ x: 0, y: 0 }],
      props: [entry('chest', 'row', 3)],
    });
    expect(props.map(({ x }) => x).sort()).toStrictEqual([1, 2]);
  });
});

describe('the room stays in one piece', () => {
  test('a prop that blocks is left out where it would cut a corridor in two', () => {
    const result = furnish({
      rooms: [room('a', 0, 0, 7, 1)],
      doorCells: [
        { x: 0, y: 0 },
        { x: 6, y: 0 },
      ],
      props: [entry('column', 'center', 2)],
    });
    expect(result.props).toHaveLength(0);
    expect(result.shortfalls).toStrictEqual([{ room: 'a', prop: 'column', wanted: 2, placed: 0 }]);
  });

  test('a prop is left out when it would fill the room', () => {
    const result = furnish({ rooms: [room('a', 0, 0, 1, 1)], props: [entry('chest')] });
    expect(result.props).toHaveLength(0);
  });

  test('props that do not block may fill a corridor', () => {
    const result = furnish({
      rooms: [room('a', 0, 0, 7, 1)],
      props: [entry('rubble', 'row', 2)],
    });
    expect(result.props).toHaveLength(2);
  });

  test('a row of tall props across a two-wide room leaves a way through', () => {
    const result = furnish({
      rooms: [room('a', 0, 0, 9, 2)],
      props: [entry('chest', 'scatter', 8)],
    });
    const cells = new Set(cellsOf(result));
    const blockedColumns = [1, 2, 3, 4, 5, 6, 7].filter(
      (x) => cells.has(`${x},0`) && cells.has(`${x},1`),
    );
    expect(blockedColumns).toStrictEqual([]);
  });
});

describe('what does not fit', () => {
  test('is reported by room, prop, wanted and placed, and nothing when all fit', () => {
    const result = furnish({
      rooms: [room('a', 0, 0, 2, 2)],
      props: [entry('chest', 'scatter', 8), entry('statue', 'scatter', 1)],
    });
    expect(result.shortfalls.length).toBeGreaterThan(0);
    const [first] = result.shortfalls;
    expect(first).toMatchObject({ room: 'a', prop: 'chest', wanted: 8 });
    expect((first?.placed ?? 8) < 8).toBe(true);
    expect(furnish({ props: [entry('chest')] }).shortfalls).toStrictEqual([]);
  });

  test('is never forced over another prop', () => {
    const result = furnish({
      rooms: [room('a', 0, 0, 3, 3)],
      props: [entry('rug', 'center'), entry('rug', 'center'), entry('table', 'scatter', 8)],
    });
    const cells = cellsOf(result);
    expect(new Set(cells).size).toBe(cells.length);
  });

  test('stops at the most props a map holds', () => {
    const rooms = Array.from({ length: 12 }, (_, n) => room(`r${n}`, n * 30, 0, 30, 30));
    const props = rooms.flatMap(({ id }) =>
      Array.from({ length: 8 }, () => entry('rubble', 'scatter', 8, id)),
    );
    const result = furnishRooms({ rooms, doorCells: [], props }, 3, ids());
    expect(result.props).toHaveLength(MAX_PROPS);
    expect(result.shortfalls.length).toBeGreaterThan(0);
  });
});

describe('several rooms', () => {
  test('are furnished each with its own entries and no prop crosses into another', () => {
    const rooms = [room('a', 0, 0, 5, 5), room('b', 5, 0, 5, 5)];
    const result = furnishRooms(
      {
        rooms,
        doorCells: [],
        props: [entry('table', 'scatter', 3, 'a'), entry('chest', 'scatter', 3, 'b')],
      },
      5,
      ids(),
    );
    for (const prop of result.props) {
      const box = propBox(prop) as NonNullable<ReturnType<typeof propBox>>;
      const home = prop.propId === 'table' ? rooms[0] : rooms[1];
      expect(box.x).toBeGreaterThanOrEqual(home?.x ?? 99);
      expect(box.x + box.width).toBeLessThanOrEqual((home?.x ?? 0) + (home?.width ?? 0));
    }
    expect(result.props.filter((prop) => prop.propId === 'table')).toHaveLength(3);
  });

  test('a room with no entries gets nothing', () => {
    expect(furnish({ props: [] })).toStrictEqual({ props: [], shortfalls: [] });
  });
});

describe('any plan', () => {
  test('gives props that fit their room, never overlap and know the catalogue', () => {
    const catalogue = ['sarcophagus', 'table', 'column', 'chair', 'bench', 'rug', 'cobweb', 'tree'];
    const places: PropPlace[] = ['center', 'wall', 'corner', 'row', 'scatter', 'door-side'];
    for (let seed = 1; seed <= 60; seed++) {
      const width = 2 + (seed % 9);
      const height = 1 + ((seed * 7) % 8);
      const rooms = [room('a', 0, 0, width, height)];
      const props = catalogue.flatMap((name, n) =>
        n % 2 === seed % 2
          ? [entry(name, places[(seed + n) % places.length], 1 + ((seed + n) % 4))]
          : [],
      );
      const { props: placed } = furnishRooms(
        {
          rooms,
          doorCells: [
            { x: 0, y: 0 },
            { x: width - 1, y: height - 1 },
          ],
          props,
        },
        seed,
        ids(),
      );
      const seen = new Set<string>();
      for (const prop of placed) {
        expect(propById(prop.propId)).toBeDefined();
        const box = propBox(prop) as NonNullable<ReturnType<typeof propBox>>;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y + box.height).toBeLessThanOrEqual(height);
        for (const { x, y } of propCells(prop)) {
          expect(seen.has(`${x},${y}`)).toBe(false);
          seen.add(`${x},${y}`);
        }
      }
    }
  });
});

describe('details of the rules', () => {
  test('a prop that does not block does not count against the room staying in one piece', () => {
    const { props } = furnish({
      rooms: [room('a', 0, 0, 2, 1)],
      props: [entry('rubble', 'scatter'), entry('chest', 'scatter')],
    });
    expect(props.map((prop) => prop.propId).sort()).toStrictEqual(['chest', 'rubble']);
  });

  test('a door cell just outside the room is not one of its doors', () => {
    const { props } = furnish({
      rooms: [room('a', 0, 0, 7, 1)],
      doorCells: [
        { x: 0, y: 0 },
        { x: 7, y: 0 },
      ],
      props: [entry('column')],
    });
    expect(props.map(({ x }) => x)).toStrictEqual([6]);
  });

  test('nor is one just below it', () => {
    const { props } = furnish({
      rooms: [room('a', 0, 0, 7, 1)],
      doorCells: [
        { x: 0, y: 0 },
        { x: 6, y: 1 },
      ],
      props: [entry('column')],
    });
    expect(props.map(({ x }) => x)).toStrictEqual([6]);
  });

  test('the way from a door goes to the nearest other door, not the farthest', () => {
    let covered = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { props } = furnish(
        {
          rooms: [room('a', 0, 0, 9, 2)],
          doorCells: [
            { x: 0, y: 0 },
            { x: 2, y: 0 },
            { x: 8, y: 1 },
          ],
          props: [entry('chest', 'scatter', 12)],
        },
        seed,
      );
      if (cellsOf({ props, shortfalls: [] }).includes('5,0')) covered++;
    }
    expect(covered).toBeGreaterThan(0);
  });

  test('the way bends once: along the row of the first door and then down the column of the second', () => {
    const { props } = furnish({
      rooms: [room('a', 0, 0, 3, 3)],
      doorCells: [
        { x: 0, y: 0 },
        { x: 2, y: 2 },
      ],
      props: [entry('column', 'corner', 4)],
    });
    expect(props).toHaveLength(0);
  });

  test('the way goes down the column of the second door as well as along the row of the first', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { props } = furnish(
        {
          rooms: [room('a', 0, 0, 3, 3)],
          doorCells: [
            { x: 0, y: 0 },
            { x: 2, y: 2 },
          ],
          props: [entry('chest', 'scatter', 4)],
        },
        seed,
      );
      const cells = cellsOf({ props, shortfalls: [] });
      expect(cells).not.toContain('2,1');
      expect(cells).not.toContain('0,1');
    }
  });

  test('a door cell just left of the room, or just above it, is not one of its doors', () => {
    const left = furnish({
      rooms: [room('a', 2, 2, 5, 1)],
      doorCells: [
        { x: 1, y: 2 },
        { x: 6, y: 2 },
      ],
      props: [entry('column')],
    });
    expect(spots(left)).toStrictEqual(['2,2/0']);
    const above = furnish({
      rooms: [room('a', 0, 2, 7, 1)],
      doorCells: [
        { x: 0, y: 2 },
        { x: 6, y: 1 },
      ],
      props: [entry('column')],
    });
    expect(spots(above)).toStrictEqual(['6,2/0']);
  });

  test('the way from a door goes to the first of the nearest doors, whatever the order of the others', () => {
    let covered = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const result = furnish(
        {
          rooms: [room('a', 0, 0, 5, 3)],
          doorCells: [
            { x: 2, y: 2 },
            { x: 4, y: 2 },
            { x: 2, y: 0 },
            { x: 1, y: 0 },
          ],
          props: [entry('chest', 'scatter', 12)],
        },
        seed,
      );
      if (cellsOf(result).includes('2,1')) covered++;
    }
    expect(covered).toBeGreaterThan(0);
  });

  test('a prop that blocks may lie where only a step to the left or up joins the rest of the room', () => {
    expect(
      spots(furnish({ rooms: [room('a', 0, 0, 2, 2)], props: [entry('column')] })),
    ).toStrictEqual(['0,0/0']);
    expect(
      spots(furnish({ rooms: [room('a', 0, 0, 3, 2)], props: [entry('column')] })),
    ).toStrictEqual(['1,0/0']);
  });

  test('a prop that is as wide as it is tall is never turned', () => {
    for (const rooms of [room('a', 0, 0, 7, 3), room('a', 0, 0, 3, 7)]) {
      const { props } = furnish({ rooms: [rooms], props: [entry('chair', 'scatter', 3)] });
      expect(props.map((prop) => prop.rotation)).toStrictEqual([0, 0, 0]);
    }
  });
});

describe('where they go, to the cell', () => {
  const placed = (
    over: Partial<FurnishInput> & { room?: PlanRoom },
    prop: string,
    place: PropPlace,
    count: number,
    seed = 1,
  ) =>
    spots(
      furnish(
        {
          rooms: [over.room ?? room('a', 0, 0, 7, 5)],
          doorCells: over.doorCells ?? [],
          props: [entry(prop, place, count)],
        },
        seed,
      ),
    );

  test('scatter follows the seed', () => {
    expect(placed({}, 'crate', 'scatter', 6, 11)).toStrictEqual([
      '3,4/0',
      '3,1/0',
      '2,2/0',
      '6,4/0',
      '4,2/0',
      '1,0/0',
    ]);
    expect(placed({}, 'crate', 'scatter', 6, 12)).toStrictEqual([
      '5,0/0',
      '3,3/0',
      '2,4/0',
      '1,4/0',
      '4,0/0',
      '2,1/0',
    ]);
    expect(placed({}, 'table', 'scatter', 4, 5)).toStrictEqual([
      '5,2/90',
      '1,0/0',
      '1,2/90',
      '4,3/90',
    ]);
  });

  test('corner takes the corners in an order that follows the seed', () => {
    expect(placed({}, 'column', 'corner', 4, 1)).toStrictEqual([
      '6,0/0',
      '0,4/0',
      '0,0/0',
      '6,4/0',
    ]);
    expect(placed({}, 'column', 'corner', 4, 2)).toStrictEqual([
      '0,4/0',
      '6,4/0',
      '6,0/0',
      '0,0/0',
    ]);
    expect(placed({}, 'column', 'corner', 4, 4)).toStrictEqual([
      '6,4/0',
      '0,4/0',
      '0,0/0',
      '6,0/0',
    ]);
  });

  test('wall lays long props along every wall, turned to run with it', () => {
    expect(placed({}, 'sarcophagus', 'wall', 8)).toStrictEqual([
      '0,0/90',
      '5,4/90',
      '4,0/90',
      '0,4/90',
      '2,0/90',
      '2,4/90',
      '6,0/0',
      '0,1/0',
    ]);
    expect(placed({}, 'table', 'wall', 6)).toStrictEqual([
      '0,0/0',
      '5,4/0',
      '4,0/0',
      '0,4/0',
      '2,0/0',
      '2,4/0',
    ]);
  });

  test('wall puts small props anywhere along all four walls, each far from the others', () => {
    expect(placed({}, 'barrel', 'wall', 8)).toStrictEqual([
      '0,0/0',
      '6,4/0',
      '5,0/0',
      '1,4/0',
      '2,0/0',
      '0,2/0',
      '6,2/0',
      '3,4/0',
    ]);
  });

  test('row runs along the longer side, and along the rows of a square room', () => {
    expect(placed({ room: room('a', 0, 0, 5, 5) }, 'chest', 'row', 3)).toStrictEqual([
      '0,2/0',
      '1,2/0',
      '2,2/0',
    ]);
    expect(placed({ room: room('a', 0, 0, 5, 5) }, 'bench', 'row', 3)).toStrictEqual([
      '0,2/0',
      '2,2/0',
      '4,2/90',
    ]);
  });

  test('a prop lies along the longer side of a square room, as in a wide one', () => {
    expect(placed({ room: room('a', 0, 0, 5, 5) }, 'table', 'center', 1)).toStrictEqual(['1,2/0']);
    expect(placed({ room: room('a', 0, 0, 5, 5) }, 'sarcophagus', 'center', 1)).toStrictEqual([
      '1,2/90',
    ]);
  });

  test('center spreads props out in turn above, to the sides and below the first', () => {
    expect(placed({}, 'chair', 'center', 5)).toStrictEqual([
      '3,2/0',
      '3,0/0',
      '1,2/0',
      '5,2/0',
      '3,4/0',
    ]);
    expect(placed({ room: room('a', 0, 0, 3, 9) }, 'chair', 'center', 5)).toStrictEqual([
      '1,4/0',
      '1,2/0',
      '1,6/0',
      '1,0/0',
      '1,8/0',
    ]);
    expect(placed({ room: room('a', 0, 0, 9, 3) }, 'chair', 'center', 5)).toStrictEqual([
      '4,1/0',
      '2,1/0',
      '6,1/0',
      '0,1/0',
      '8,1/0',
    ]);
  });

  test('door-side goes beside the nearest door', () => {
    expect(placed({ doorCells: [{ x: 3, y: 4 }] }, 'barrel', 'door-side', 2)).toStrictEqual([
      '3,3/0',
      '2,4/0',
    ]);
    expect(placed({ doorCells: [{ x: 3, y: 0 }] }, 'barrel', 'door-side', 2)).toStrictEqual([
      '2,0/0',
      '4,0/0',
    ]);
    expect(
      placed(
        {
          room: room('a', 0, 0, 9, 5),
          doorCells: [
            { x: 0, y: 2 },
            { x: 8, y: 2 },
          ],
        },
        'barrel',
        'door-side',
        2,
      ),
    ).toStrictEqual(['0,1/0', '8,1/0']);
  });
});

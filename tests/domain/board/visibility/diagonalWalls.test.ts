import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../../src/domain/board/edges';
import type { Diagonal, GridMap } from '../../../../src/domain/board/GridMap';
import { computeVisibility } from '../../../../src/domain/board/visibility/computeVisibility';
import { lightLevels, lightReach } from '../../../../src/domain/board/visibility/lightLevels';
import { buildOpacity, SIGHT_SCALE } from '../../../../src/domain/board/visibility/opacity';
import { shadowcast } from '../../../../src/domain/board/visibility/shadowcast';
import { srdVision } from '../../../../src/domain/mechanics/srd/srdVision';
import { openMap, withEdge } from '../moveFixtures';
import { torch } from './visibilityFixtures';

const WALL = { kind: 'wall' } as const;

const viewer = (at: Cell) => ({
  id: 'V',
  x: at.x,
  y: at.y,
  size: 1,
  category: 'medium' as const,
  label: 'V',
  kind: 'player' as const,
  side: 'party' as const,
  hidden: false,
  monsterId: null,
  ownerId: null,
});

const withDiagonals = (map: GridMap, marks: readonly [number, number, Diagonal][]): GridMap => ({
  ...map,
  diagonals: map.diagonals.map((diagonal, index) => {
    const mark = marks.find(([x, y]) => y * map.width + x === index);
    return mark ? mark[2] : diagonal;
  }),
});

const picture = (map: GridMap, scale: number): string[] => {
  const { columns, rows, pad, stride, opaque } = buildOpacity(map, scale);
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) => {
      const tile = opaque[(row + pad) * stride + column + pad];
      return tile ? '#' : '.';
    }).join(''),
  );
};

const alone = (diagonal: Diagonal, scale: number): string[] =>
  picture(withDiagonals(openMap(3, 3), [[1, 1, diagonal]]), scale);

describe('the opacity of a diagonal wall', () => {
  it('is a line of tiles from corner to corner of its cell, ends included, one tile wide to the right', () => {
    expect(alone('backslash', 4)).toEqual([
      '#############',
      '#...........#',
      '#...........#',
      '#...........#',
      '#...##......#',
      '#....##.....#',
      '#.....##....#',
      '#......##...#',
      '#.......#...#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#############',
    ]);
  });

  it('runs the other way for a slash, and at scale 2 too', () => {
    expect(alone('slash', 4)).toEqual([
      '#############',
      '#...........#',
      '#...........#',
      '#...........#',
      '#.......#...#',
      '#......##...#',
      '#.....##....#',
      '#....##.....#',
      '#...##......#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#############',
    ]);
    expect(alone('slash', 2)).toEqual([
      '#######',
      '#.....#',
      '#...#.#',
      '#..##.#',
      '#.##..#',
      '#.....#',
      '#######',
    ]);
  });

  it('lists the cells with a diagonal, and draws nothing for a cell without one', () => {
    const map = withDiagonals(openMap(5, 5), [
      [1, 1, 'none'],
      [3, 2, 'slash'],
      [0, 4, 'backslash'],
    ]);
    expect(buildOpacity(map, 4).crossed).toEqual([13, 20]);
    expect(picture(map, 4)).not.toEqual(picture(openMap(5, 5), 4));
    expect(picture(withDiagonals(openMap(5, 5), [[1, 1, 'none']]), 4)).toEqual(
      picture(openMap(5, 5), 4),
    );
    expect(buildOpacity(openMap(5, 5), 4).crossed).toEqual([]);
  });
});

describe('seeing a cell with a diagonal wall', () => {
  const look = (map: GridMap, origin: Cell, side = 7): Uint8Array =>
    shadowcast(buildOpacity(map, SIGHT_SCALE), origin).slice(0, side * side);

  it('sees the cell from either side, and not what lies right behind it', () => {
    const map = withDiagonals(openMap(7, 7), [[3, 3, 'backslash']]);
    const left = look(map, { x: 1, y: 3 });
    expect(left[3 * 7 + 3]).toBe(1);
    expect(left[3 * 7 + 5]).toBe(0);
    const right = look(map, { x: 5, y: 3 });
    expect(right[3 * 7 + 3]).toBe(1);
    expect(right[3 * 7 + 1]).toBe(0);
  });

  it.each([
    {
      side: 'above',
      viewer: { x: 2, y: 1 },
      wall: [
        { x: 2, y: 1 },
        { x: 2, y: 2 },
      ],
    },
    {
      side: 'right',
      viewer: { x: 3, y: 2 },
      wall: [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
      ],
    },
    {
      side: 'below',
      viewer: { x: 2, y: 3 },
      wall: [
        { x: 2, y: 2 },
        { x: 2, y: 3 },
      ],
    },
    {
      side: 'left',
      viewer: { x: 1, y: 2 },
      wall: [
        { x: 1, y: 2 },
        { x: 2, y: 2 },
      ],
    },
  ])(
    'does not see it from the neighbour $side across a wall, and does once that side is open',
    ({ viewer, wall }) => {
      const sides: [Cell, Cell][] = [
        [
          { x: 2, y: 1 },
          { x: 2, y: 2 },
        ],
        [
          { x: 2, y: 2 },
          { x: 3, y: 2 },
        ],
        [
          { x: 2, y: 2 },
          { x: 2, y: 3 },
        ],
        [
          { x: 1, y: 2 },
          { x: 2, y: 2 },
        ],
      ];
      const sealed = sides.reduce(
        (map, [a, b]) => withEdge(map, a, b, WALL),
        withDiagonals(openMap(5, 5), [[2, 2, 'backslash']]),
      );
      const open = withEdge(sealed, wall[0] as Cell, wall[1] as Cell, { kind: 'none' });
      const index = 2 * 5 + 2;
      expect(shadowcast(buildOpacity(sealed, SIGHT_SCALE), viewer)[index]).toBe(0);
      expect(shadowcast(buildOpacity(open, SIGHT_SCALE), viewer)[index]).toBe(1);
    },
  );

  it('sees it one cell beyond the reach of the sweep, as far as the neighbour it is seen from', () => {
    const map = withDiagonals(openMap(7, 7), [[3, 3, 'slash']]);
    const from = (reach: number) =>
      shadowcast(buildOpacity(map, SIGHT_SCALE), { x: 0, y: 3 }, reach)[3 * 7 + 3];
    expect(from(1)).toBe(0);
    expect(from(2)).toBe(1);
  });

  it('reveals cells at the border of the map without leaving the array', () => {
    const map = withDiagonals(openMap(5, 5), [
      [4, 4, 'backslash'],
      [0, 0, 'backslash'],
      [4, 0, 'slash'],
      [0, 4, 'slash'],
    ]);
    const seen = shadowcast(buildOpacity(map, SIGHT_SCALE), { x: 2, y: 2 });
    expect(seen).toHaveLength(25);
    expect([seen[0], seen[4], seen[20], seen[24]]).toEqual([1, 1, 1, 1]);
  });

  it('does not reveal a diagonal cell through another that was itself only revealed', () => {
    let map = withDiagonals(openMap(5, 5), [
      [2, 2, 'slash'],
      [3, 2, 'backslash'],
    ]);
    for (let x = 0; x < 5; x++) {
      map = withEdge(map, { x, y: 1 }, { x, y: 2 }, WALL);
      map = withEdge(map, { x, y: 2 }, { x, y: 3 }, WALL);
    }
    const seen = shadowcast(buildOpacity(map, SIGHT_SCALE), { x: 1, y: 2 });
    expect([seen[2 * 5 + 2], seen[2 * 5 + 3], seen[2 * 5 + 4]]).toEqual([1, 0, 0]);
  });
});

type Scene = { name: string; map: GridMap; far: (viewer: Cell) => Cell[]; places: Cell[] };

const cells = (width: number, height: number): Cell[] =>
  Array.from({ length: width * height }, (_, index) => ({
    x: index % width,
    y: Math.floor(index / width),
  }));

/** A square cut corner to corner by a run of diagonal cells: nothing on one side sees the other. */
const split = (size: number, diagonal: Diagonal): Scene => {
  const marks = Array.from({ length: size }, (_, i): [number, number, Diagonal] => [
    i,
    diagonal === 'backslash' ? i : size - 1 - i,
    diagonal,
  ]);
  const map = withDiagonals(openMap(size, size), marks);
  const side = (cell: Cell): number =>
    diagonal === 'backslash' ? Math.sign(cell.x - cell.y) : Math.sign(cell.x + cell.y - (size - 1));
  return {
    name: `a ${size} by ${size} square cut by a ${diagonal} wall`,
    map,
    places: cells(size, size).filter((cell) => side(cell) !== 0),
    far: (from) => cells(size, size).filter((cell) => side(cell) === -side(from)),
  };
};

/** A room whose four corners are cut by diagonal cells welded to its walls. */
const chamfered = (): Scene => {
  const marks: [number, number, Diagonal][] = [
    [1, 1, 'slash'],
    [7, 1, 'backslash'],
    [1, 7, 'backslash'],
    [7, 7, 'slash'],
  ];
  let map = withDiagonals(openMap(9, 9), marks);
  for (let i = 2; i <= 6; i++) {
    map = withEdge(map, { x: i, y: 0 }, { x: i, y: 1 }, WALL);
    map = withEdge(map, { x: i, y: 7 }, { x: i, y: 8 }, WALL);
    map = withEdge(map, { x: 0, y: i }, { x: 1, y: i }, WALL);
    map = withEdge(map, { x: 7, y: i }, { x: 8, y: i }, WALL);
  }
  const inside = (cell: Cell): boolean =>
    cell.x >= 1 &&
    cell.x <= 7 &&
    cell.y >= 1 &&
    cell.y <= 7 &&
    !marks.some(([x, y]) => x === cell.x && y === cell.y);
  return {
    name: 'a room with its four corners cut',
    map,
    places: cells(9, 9).filter(inside),
    far: () =>
      cells(9, 9).filter(
        (cell) => !inside(cell) && !marks.some(([x, y]) => x === cell.x && y === cell.y),
      ),
  };
};

const SCENES: Scene[] = [
  split(7, 'backslash'),
  split(7, 'slash'),
  split(4, 'backslash'),
  chamfered(),
];

describe('nothing is seen or lit through a diagonal wall, nor past its corners', () => {
  for (const scene of SCENES) {
    it(`holds in ${scene.name}, from every cell and with every light`, () => {
      for (const place of scene.places) {
        const map = { ...scene.map, tokens: [viewer(place)] };
        const light = torch(place.x, place.y, 1000, 1000);
        const seen = computeVisibility(
          map,
          [{ tokenId: 'V', senses: { darkvisionFeet: 1000 } }],
          [light],
          srdVision,
        );
        const reach = lightReach(map, buildOpacity(map, SIGHT_SCALE), light);
        const levels = lightLevels(map, buildOpacity(map, SIGHT_SCALE), [light], srdVision);
        for (const far of scene.far(place)) {
          const where = `(${far.x}, ${far.y}) from (${place.x}, ${place.y})`;
          const index = far.y * map.width + far.x;
          expect(seen.inSight[index], `${where}: sight`).toBe(false);
          expect(seen.perceived[index], `${where}: perceived`).toBe('dark');
          expect(reach[index], `${where}: reach`).toBe(0);
          expect(levels[index], `${where}: light`).toBe(map.ambientLight);
        }
      }
    });
  }

  it('still sees along its own side, up to the wall', () => {
    const scene = split(7, 'backslash');
    const map = { ...scene.map, tokens: [viewer({ x: 6, y: 0 })] };
    const seen = computeVisibility(
      map,
      [{ tokenId: 'V', senses: { darkvisionFeet: 100 } }],
      [],
      srdVision,
    );
    const sees = (x: number, y: number) => seen.inSight[y * 7 + x];
    expect(sees(0, 0)).toBe(true);
    expect(sees(3, 3)).toBe(true);
    expect(sees(5, 1)).toBe(true);
    expect(sees(1, 5)).toBe(false);
  });
});

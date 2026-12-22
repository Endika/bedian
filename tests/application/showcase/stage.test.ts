import { expect, test } from 'vitest';
import { type StagePlan, stageOf, withDoor } from '../../../src/application/showcase/stage';
import { horizontalIndex, verticalIndex } from '../../../src/domain/board/edges';

const plan = (over: Partial<StagePlan> = {}): StagePlan => ({
  width: 5,
  height: 4,
  rooms: [{ x: 1, y: 1, width: 2, height: 1, material: 'wood' }],
  ambience: [],
  doors: [],
  props: [],
  lights: [],
  tokens: [],
  ...over,
});

const built = (edges: readonly { kind: string }[]): number[] =>
  edges.flatMap(({ kind }, index) => (kind === 'none' ? [] : [index]));

test('walls a room all round and nothing else', () => {
  const { edges } = stageOf(plan());
  expect(built(edges.horizontal)).toEqual([
    horizontalIndex(5, 1, 1),
    horizontalIndex(5, 2, 1),
    horizontalIndex(5, 1, 2),
    horizontalIndex(5, 2, 2),
  ]);
  expect(built(edges.vertical)).toEqual([verticalIndex(5, 1, 1), verticalIndex(5, 3, 1)]);
  expect(edges.vertical[verticalIndex(5, 1, 1)]).toEqual({ kind: 'wall' });
});

test('walls every row of a deep room', () => {
  const { edges } = stageOf(
    plan({ rooms: [{ x: 1, y: 1, width: 1, height: 2, material: 'wood' }] }),
  );
  expect(built(edges.vertical)).toEqual([
    verticalIndex(5, 1, 1),
    verticalIndex(5, 2, 1),
    verticalIndex(5, 1, 2),
    verticalIndex(5, 2, 2),
  ]);
});

test('paints the floor of the cells of each room only', () => {
  const { floor } = stageOf(
    plan({
      rooms: [
        { x: 1, y: 1, width: 2, height: 1, material: 'wood' },
        { x: 4, y: 0, width: 1, height: 2, material: 'cobble' },
      ],
    }),
  );
  expect(floor.flatMap((material, index) => (material ? [[index, material]] : []))).toEqual([
    [4, 'cobble'],
    [6, 'wood'],
    [7, 'wood'],
    [9, 'cobble'],
  ]);
});

test('fills the cells of each stretch with its ambience', () => {
  const { ambience } = stageOf(
    plan({
      ambience: [
        { kind: 'mist', intensity: 2, x: 1, y: 1, width: 2, height: 2 },
        { kind: 'dust', intensity: 1, x: 4, y: 3, width: 1, height: 1 },
      ],
    }),
  );
  expect(ambience).toEqual([
    { id: 'mood-0', kind: 'mist', intensity: 2, cells: [6, 7, 11, 12] },
    { id: 'mood-1', kind: 'dust', intensity: 1, cells: [19] },
  ]);
});

test('puts closed doors in the walls, and tells the props and the lights apart', () => {
  const light = {
    x: 0,
    y: 0,
    brightFeet: 5,
    dimFeet: 5,
    color: '#ffffff',
    flicker: 'none',
  } as const;
  const map = stageOf(
    plan({
      doors: [
        [
          { x: 2, y: 1 },
          { x: 3, y: 1 },
        ],
      ],
      props: [
        { propId: 'barrel', x: 1, y: 1, rotation: 0 },
        { propId: 'crate', x: 2, y: 1, rotation: 0 },
      ],
      lights: [light, light],
    }),
  );
  expect(map.edges.vertical[verticalIndex(5, 3, 1)]).toEqual({ kind: 'door', state: 'closed' });
  expect(map.props).toEqual([
    { id: 'prop-0', propId: 'barrel', x: 1, y: 1, rotation: 0 },
    { id: 'prop-1', propId: 'crate', x: 2, y: 1, rotation: 0 },
  ]);
  expect(map.lights).toEqual([
    { ...light, id: 'light-0', tokenId: null },
    { ...light, id: 'light-1', tokenId: null },
  ]);
});

test('refuses a door between cells that do not touch', () => {
  const far = [
    { x: 0, y: 0 },
    { x: 2, y: 0 },
  ] as const;
  expect(() => withDoor(stageOf(plan()), far, 'open')).toThrow(
    'A door goes between two cells that are side by side',
  );
});

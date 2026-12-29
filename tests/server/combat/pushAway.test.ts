import { expect, test } from 'vitest';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { pushAway } from '../../../src/server/combat/pushAway';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { boardToken } from '../board/boardFixtures';

const MAP = openMap(9, 9);
const at = (id: string, x: number, y: number, size = 1) => boardToken({ id, x, y, size });
const pushed = at('pushed', 4, 4);

const push = (
  from: ReturnType<typeof at>,
  {
    map = MAP,
    others = [] as ReturnType<typeof at>[],
    who = pushed,
  }: { map?: GridMap; others?: ReturnType<typeof at>[]; who?: ReturnType<typeof at> } = {},
) => pushAway(map, [from, who, ...others], from, who);

test.each([
  ['the west', 3, 4, { x: 5, y: 4 }],
  ['the east', 5, 4, { x: 3, y: 4 }],
  ['the north', 4, 3, { x: 4, y: 5 }],
  ['the south', 4, 5, { x: 4, y: 3 }],
  ['a corner', 3, 3, { x: 5, y: 5 }],
  ['the other corner', 5, 3, { x: 3, y: 5 }],
])('from %s it goes straight away', (_, x, y, cell) => {
  expect(push(at('me', x, y))).toStrictEqual(cell);
});

test('goes aside of who is behind, and never nearer nor round', () => {
  const me = at('me', 3, 4);
  const behind = [at('a', 5, 4)];
  expect(push(me, { others: behind })).toStrictEqual({ x: 5, y: 3 });
  behind.push(at('b', 5, 3));
  expect(push(me, { others: behind })).toStrictEqual({ x: 5, y: 5 });
  behind.push(at('c', 5, 5));
  expect(push(me, { others: behind })).toBeNull();
  expect(push(at('me', 4, 3), { others: [at('a', 4, 5)] })).toStrictEqual({ x: 3, y: 5 });
});

test('a wall, bad ground and the end of the map stop it', () => {
  const me = at('me', 3, 4);
  const wall = withEdge(MAP, { x: 4, y: 4 }, { x: 5, y: 4 }, { kind: 'wall' });
  expect(push(me, { map: wall })).toBeNull();
  const terrain = MAP.terrain.map((one, index) => (index === 4 * 9 + 5 ? 'impassable' : one));
  expect(push(me, { map: { ...MAP, terrain } })).toBeNull();
  expect(push(at('me', 7, 4), { who: at('edge', 8, 4) })).toBeNull();
});

test('ground that is hard to walk does not', () => {
  const terrain = MAP.terrain.map(() => 'difficult' as const);
  expect(push(at('me', 3, 4), { map: { ...MAP, terrain } })).toStrictEqual({ x: 5, y: 4 });
});

test('a big creature goes from its middle', () => {
  const ogre = at('ogre', 4, 4, 2);
  expect(push(at('me', 3, 4), { who: ogre })).toStrictEqual({ x: 5, y: 5 });
  expect(push(at('me', 4, 3), { who: ogre })).toStrictEqual({ x: 5, y: 5 });
  expect(push(at('me', 5, 3), { who: ogre })).toStrictEqual({ x: 3, y: 5 });
  expect(push(at('me', 3, 5), { who: ogre })).toStrictEqual({ x: 5, y: 3 });
  expect(push(at('giant', 2, 4, 2), { who: ogre })).toStrictEqual({ x: 5, y: 4 });
});

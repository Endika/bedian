import { expect, test } from 'vitest';
import { setFloor } from '../../../src/application/board/editor/floor';
import { isOverChasm, withOpenChasms } from '../../../src/domain/board/chasm';
import { findPath } from '../../../src/domain/board/findPath';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { context, mover, openMap } from './moveFixtures';

/** A chasm two cells wide and one high at (2, 1), beside lava at (0, 0). */
const map = setFloor(setFloor(openMap(6, 6), [8, 9], 'chasm'), [0], 'lava');

test('whoever has ground under any part of it holds on', () => {
  expect(isOverChasm(map, { x: 2, y: 1, size: 1 })).toBe(true);
  expect(isOverChasm(map, { x: 1, y: 1, size: 1 })).toBe(false);
  expect(isOverChasm(map, { x: 2, y: 2, size: 1 })).toBe(false);
  expect(isOverChasm(map, { x: 2, y: 1, size: 2 })).toBe(false);
  const wide = setFloor(map, [14, 15], 'chasm');
  expect(isOverChasm(wide, { x: 2, y: 1, size: 2 })).toBe(true);
});

test('opening the chasms opens nothing else', () => {
  const { terrain } = withOpenChasms(map);
  expect([terrain[8], terrain[9], terrain[0]]).toStrictEqual(['normal', 'normal', 'impassable']);
});

test('nobody walks into a chasm, and who is in one walks out', () => {
  const walk = (from: [number, number], x: number, y: number) =>
    findPath(map, mover(...from), { x, y }, srdMovement, context());
  expect(walk([1, 1], 2, 1)).toBeNull();
  expect(walk([1, 1], 4, 1)?.path).not.toContainEqual({ x: 2, y: 1 });
  expect(walk([2, 1], 2, 2)?.path).toStrictEqual([{ x: 2, y: 2 }]);
});

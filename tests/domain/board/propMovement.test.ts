import { describe, expect, it } from 'vitest';
import { findPath } from '../../../src/domain/board/findPath';
import { buildWorld, canStopAt, checkStep } from '../../../src/domain/board/moveStep';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { context, mover, openMap } from './moveFixtures';
import { placed, withProps } from './propFixtures';

const world = (map: ReturnType<typeof openMap>, x = 0, y = 0) =>
  buildWorld(map, mover(x, y), srdMovement, context());

describe('a prop that blocks movement', () => {
  const map = withProps(openMap(6, 6), [placed('sarcophagus', 2, 2)]);

  it.each([
    { name: 'its first cell', to: { x: 2, y: 2 }, from: { x: 1, y: 2 } },
    { name: 'its second cell', to: { x: 2, y: 3 }, from: { x: 1, y: 3 } },
  ])('cannot be entered at $name', ({ from, to }) => {
    expect(checkStep(world(map, from.x, from.y), from, to, false)).toEqual({
      ok: false,
      reason: 'impassable_terrain',
    });
  });

  it('is no place to stop, and the cells around it are', () => {
    const w = world(map);
    expect(canStopAt(w, { x: 2, y: 2 })).toBe(false);
    expect(canStopAt(w, { x: 2, y: 3 })).toBe(false);
    expect(canStopAt(w, { x: 2, y: 4 })).toBe(true);
    expect(canStopAt(w, { x: 1, y: 2 })).toBe(true);
  });

  it('cannot be cut across a corner of it', () => {
    expect(checkStep(world(map, 1, 3), { x: 1, y: 3 }, { x: 2, y: 4 }, false)).toEqual({
      ok: false,
      reason: 'corner_cut',
    });
  });

  it('is walked around by a path', () => {
    const route = findPath(map, mover(0, 2), { x: 4, y: 2 }, srdMovement, context());
    expect(route?.path.some(({ x, y }) => x === 2 && (y === 2 || y === 3))).toBe(false);
    expect(route?.cost).toBe(20);
  });

  it('covers the other cells when it is turned a quarter', () => {
    const turned = withProps(openMap(6, 6), [placed('sarcophagus', 2, 2, 90)]);
    const w = world(turned);
    expect(canStopAt(w, { x: 3, y: 2 })).toBe(false);
    expect(canStopAt(w, { x: 2, y: 3 })).toBe(true);
  });

  it('blocks a large creature that would overlap it', () => {
    const big = { ...mover(0, 2), size: 2, category: 'large' as const };
    const w = buildWorld(map, big, srdMovement, context());
    expect(checkStep(w, { x: 0, y: 2 }, { x: 1, y: 2 }, false)).toEqual({
      ok: false,
      reason: 'impassable_terrain',
    });
  });
});

describe('a prop that does not block movement', () => {
  it('is walked over, at the cost of the ground', () => {
    const map = withProps(openMap(6, 6), [placed('chair', 2, 2), placed('rug', 3, 3)]);
    expect(checkStep(world(map, 1, 2), { x: 1, y: 2 }, { x: 2, y: 2 }, false)).toEqual({
      ok: true,
      feet: 5,
    });
    expect(canStopAt(world(map), { x: 3, y: 3 })).toBe(true);
  });

  it('and so is a prop the catalogue does not know', () => {
    const map = withProps(openMap(6, 6), [placed('dragon', 2, 2)]);
    expect(canStopAt(world(map), { x: 2, y: 2 })).toBe(true);
  });
});

describe('a map without props', () => {
  it('moves as ever', () => {
    expect(checkStep(world(openMap(6, 6)), { x: 0, y: 0 }, { x: 1, y: 0 }, false)).toEqual({
      ok: true,
      feet: 5,
    });
  });
});

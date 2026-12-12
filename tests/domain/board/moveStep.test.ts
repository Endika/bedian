import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../src/domain/board/edges';
import type { Edge, GridMap, MapToken, Terrain } from '../../../src/domain/board/GridMap';
import { buildWorld, checkStep } from '../../../src/domain/board/moveStep';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { context, mover, openMap, pawn, withTerrain, withWall } from './moveFixtures';

const worldOf = (map: GridMap, token: MapToken) => buildWorld(map, token, srdMovement, context());

describe('buildWorld', () => {
  it('lists the other token on every cell it covers, and nobody elsewhere', () => {
    const ogre = pawn('ogre', 1, 1, 2);
    const world = worldOf(openMap(4, 3, [mover(0, 0), ogre]), mover(0, 0));
    expect(world.owners).toHaveLength(12);
    const taken = world.owners.flatMap((owner, index) => (owner === ogre ? [index] : []));
    expect(taken).toEqual([5, 6, 9, 10]);
    expect(world.owners.filter((owner) => owner !== undefined)).toHaveLength(4);
    expect(Object.keys(world.owners)).toHaveLength(12);
  });

  it('leaves the cells of the token itself free', () => {
    const me = mover(0, 0, 2);
    expect(worldOf(openMap(4, 4, [me]), me).owners.every((owner) => owner === undefined)).toBe(
      true,
    );
  });
});

describe('checkStep: the answers it has worked out', () => {
  it('keeps the answer for a shift, even if the edges change afterwards', () => {
    const map = openMap(4, 4);
    const world = worldOf(map, mover(1, 1));
    expect(checkStep(world, { x: 1, y: 1 }, { x: 2, y: 1 }, false).ok).toBe(true);
    (map.edges.vertical as Edge[]).fill({ kind: 'wall' });
    expect(checkStep(world, { x: 1, y: 1 }, { x: 2, y: 1 }, false).ok).toBe(true);
  });

  it('keeps the answer for a cell at the corner, even if the terrain changes afterwards', () => {
    const map = openMap(4, 4);
    const world = worldOf(map, mover(1, 1));
    expect(checkStep(world, { x: 1, y: 1 }, { x: 2, y: 2 }, false).ok).toBe(true);
    (map.terrain as Terrain[]).fill('impassable');
    expect(checkStep(world, { x: 1, y: 1 }, { x: 2, y: 2 }, false).ok).toBe(true);
  });

  it('keeps the price of a footprint, even if the terrain changes afterwards', () => {
    const map = openMap(4, 4);
    const world = worldOf(map, mover(1, 1));
    expect(checkStep(world, { x: 1, y: 1 }, { x: 2, y: 1 }, false)).toEqual({ ok: true, feet: 5 });
    (map.terrain as Terrain[])[1 * 4 + 2] = 'difficult';
    expect(checkStep(world, { x: 1, y: 1 }, { x: 2, y: 1 }, false)).toEqual({ ok: true, feet: 5 });
  });
});

describe('checkStep: a wall on one side only', () => {
  const at: Cell = { x: 2, y: 2 };
  const sides = [
    { name: 'right', to: { x: 3, y: 2 } },
    { name: 'left', to: { x: 1, y: 2 } },
    { name: 'down', to: { x: 2, y: 3 } },
    { name: 'up', to: { x: 2, y: 1 } },
  ];

  it.each(sides)('stops only the step $name, whichever step is asked first', ({ to }) => {
    const free = sides.map((side) => side.to).filter((other) => other !== to);
    const world = worldOf(withWall(openMap(5, 5), at, to), mover(2, 2));
    for (const other of free) expect(checkStep(world, at, other, false).ok).toBe(true);
    expect(checkStep(world, at, to, false)).toEqual({ ok: false, reason: 'blocked_by_wall' });
    for (const other of free) expect(checkStep(world, at, other, false).ok).toBe(true);
  });
});

describe('checkStep: a wall that would end up inside a large token', () => {
  const cases: { name: string; from: Cell; to: Cell; wall: [Cell, Cell] }[] = [
    {
      name: 'right',
      from: { x: 0, y: 1 },
      to: { x: 1, y: 1 },
      wall: [
        { x: 2, y: 1 },
        { x: 2, y: 2 },
      ],
    },
    {
      name: 'left',
      from: { x: 2, y: 1 },
      to: { x: 1, y: 1 },
      wall: [
        { x: 1, y: 1 },
        { x: 1, y: 2 },
      ],
    },
    {
      name: 'down',
      from: { x: 1, y: 0 },
      to: { x: 1, y: 1 },
      wall: [
        { x: 1, y: 2 },
        { x: 2, y: 2 },
      ],
    },
    {
      name: 'up',
      from: { x: 1, y: 2 },
      to: { x: 1, y: 1 },
      wall: [
        { x: 1, y: 1 },
        { x: 2, y: 1 },
      ],
    },
  ];

  it.each(cases)('refuses the step $name', ({ from, to, wall }) => {
    const map = withWall(openMap(5, 5), wall[0], wall[1]);
    const world = worldOf(map, mover(from.x, from.y, 2));
    expect(checkStep(world, from, to, false)).toEqual({ ok: false, reason: 'blocked_by_wall' });
  });
});

describe('checkStep: a diagonal of a large token', () => {
  it('looks at every cell it newly covers on the way, not only the first', () => {
    const map = withTerrain(openMap(5, 5), { x: 3, y: 3 }, 'impassable');
    const world = worldOf(map, mover(2, 1, 2));
    expect(checkStep(world, { x: 2, y: 1 }, { x: 1, y: 2 }, false)).toEqual({
      ok: false,
      reason: 'corner_cut',
    });
  });
});

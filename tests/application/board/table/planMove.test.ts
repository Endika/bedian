import { describe, expect, test } from 'vitest';
import type { ViewAnswer } from '../../../../src/application/board/BoardGateway';
import { planFreeMove, planMove, planStep } from '../../../../src/application/board/table/planMove';
import { srdMovement } from '../../../../src/domain/mechanics/srd/srdMovement';
import { openMap, withWall } from '../../../domain/board/moveFixtures';
import { boardToken } from '../../../server/board/boardFixtures';

const me = boardToken({ id: 'me', x: 1, y: 1, speedFeet: 30 });

function view(overrides: Partial<ViewAnswer> = {}): ViewAnswer {
  return {
    version: 3,
    viewer: 'party',
    map: { ...openMap(8, 8), fog: false },
    fog: { explored: [] } as never,
    tokens: [me],
    viewers: ['me'],
    ...overrides,
  };
}

describe('planning a move', () => {
  test('a goal in reach is a walk, with its path and cost in feet', () => {
    const plan = planMove(view(), me, { x: 3, y: 1 }, srdMovement);
    expect(plan).toStrictEqual({
      kind: 'go',
      path: [
        { x: 2, y: 1 },
        { x: 3, y: 1 },
      ],
      cost: 10,
    });
  });

  test('the token standing where it is asked to go stays', () => {
    expect(planMove(view(), me, { x: 1, y: 1 }, srdMovement)).toStrictEqual({ kind: 'stay' });
  });

  test('a route that costs more than the speed is far, and keeps its route to show', () => {
    const map = { ...openMap(12, 8), fog: false };
    const plan = planMove(view({ map }), me, { x: 9, y: 1 }, srdMovement);
    expect(plan).toMatchObject({ kind: 'far', cost: 40 });
    expect(plan.kind === 'far' && plan.path).toHaveLength(8);
  });

  test('exactly the speed is still a walk', () => {
    const plan = planMove(
      view(),
      boardToken({ ...me, speedFeet: 10 }),
      { x: 3, y: 1 },
      srdMovement,
    );
    expect(plan).toMatchObject({ kind: 'go', cost: 10 });
  });

  test('one foot short is far', () => {
    const plan = planMove(view(), boardToken({ ...me, speedFeet: 9 }), { x: 3, y: 1 }, srdMovement);
    expect(plan).toMatchObject({ kind: 'far', cost: 10 });
  });

  test('a cell that another token holds is blocked', () => {
    const other = boardToken({ id: 'o', x: 3, y: 1, ownerId: null });
    const plan = planMove(view({ tokens: [me, other] }), me, { x: 3, y: 1 }, srdMovement);
    expect(plan).toStrictEqual({ kind: 'blocked' });
  });

  test('a goal off the map is blocked', () => {
    expect(planMove(view(), me, { x: 9, y: 1 }, srdMovement)).toStrictEqual({ kind: 'blocked' });
  });

  test('walls are walked around, as the server prices it', () => {
    const map = { ...withWall(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }), fog: false };
    const plan = planMove(view({ map }), me, { x: 2, y: 1 }, srdMovement);
    expect(plan).toMatchObject({ kind: 'go', cost: 15 });
  });

  test('a hostile token shuts a corridor, but a friendly one can be crossed', () => {
    const lane = { ...openMap(8, 1), fog: false };
    const start = boardToken({ id: 'me', x: 0, y: 0 });
    const at = (side: 'foe' | 'party') =>
      planMove(
        view({
          map: lane,
          tokens: [start, boardToken({ id: 'o', x: 1, y: 0, side, ownerId: null })],
        }),
        start,
        { x: 2, y: 0 },
        srdMovement,
      );
    expect(at('party')).toMatchObject({ kind: 'go', cost: 10 });
    expect(at('foe')).toStrictEqual({ kind: 'blocked' });
  });

  test('a foe is blocked by the party and walks through its own side', () => {
    const lane = { ...openMap(8, 1), fog: false };
    const orc = boardToken({ id: 'orc', x: 0, y: 0, side: 'foe', ownerId: null });
    const at = (side: 'foe' | 'party') =>
      planMove(
        view({
          map: lane,
          tokens: [orc, boardToken({ id: 'o', x: 1, y: 0, side, ownerId: null })],
        }),
        orc,
        { x: 2, y: 0 },
        srdMovement,
      );
    expect(at('foe')).toMatchObject({ kind: 'go', cost: 10 });
    expect(at('party')).toStrictEqual({ kind: 'blocked' });
  });
});

describe('planning a step', () => {
  test('the cell next door is a walk of one step', () => {
    expect(planStep(view(), me, { dx: 1, dy: 0 }, srdMovement)).toStrictEqual({
      kind: 'go',
      path: [{ x: 2, y: 1 }],
      cost: 5,
    });
    expect(planStep(view(), me, { dx: 0, dy: -1 }, srdMovement)).toMatchObject({
      path: [{ x: 1, y: 0 }],
    });
  });

  test('a cell that is reached only by a detour is blocked', () => {
    const map = { ...withWall(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }), fog: false };
    expect(planMove(view({ map }), me, { x: 2, y: 1 }, srdMovement).kind).toBe('go');
    expect(planStep(view({ map }), me, { dx: 1, dy: 0 }, srdMovement)).toStrictEqual({
      kind: 'blocked',
    });
  });

  test('a cell that cannot be stood on is blocked, and one off the map too', () => {
    const edge = boardToken({ id: 'me', x: 0, y: 0 });
    expect(planStep(view({ tokens: [edge] }), edge, { dx: -1, dy: 0 }, srdMovement)).toStrictEqual({
      kind: 'blocked',
    });
  });

  test('a step that stays where it is is blocked', () => {
    expect(planStep(view(), me, { dx: 0, dy: 0 }, srdMovement)).toStrictEqual({ kind: 'blocked' });
  });
});

describe('planning a free move', () => {
  test('goes to any other cell with a path of that cell alone and no cost', () => {
    expect(planFreeMove(me, { x: 7, y: 6 })).toStrictEqual({
      kind: 'go',
      path: [{ x: 7, y: 6 }],
      cost: 0,
      free: true,
    });
  });

  test('stays when the cell is the token’s own', () => {
    expect(planFreeMove(me, { x: 1, y: 1 })).toStrictEqual({ kind: 'stay' });
    expect(planFreeMove(me, { x: 1, y: 2 })).toMatchObject({ kind: 'go' });
    expect(planFreeMove(me, { x: 2, y: 1 })).toMatchObject({ kind: 'go' });
  });
});

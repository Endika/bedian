import { describe, expect, test } from 'vitest';
import type { ViewAnswer } from '../../../../src/application/board/BoardGateway';
import { planFreeMove, planMove, planStep } from '../../../../src/application/board/table/planMove';
import { srdCombat } from '../../../../src/domain/mechanics/srd/srdCombat';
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

describe('planning a move that would provoke an attack', () => {
  const goblin = boardToken({ id: 'g', label: 'Goblin', x: 2, y: 2, side: 'foe' });
  const near = [{ tokenId: 'g', reachFeet: 5 }];
  const tokens = [me, goblin];
  const plan = (goal: { x: number; y: number }, threats = near, rules = srdCombat) =>
    planMove(view({ tokens }), me, goal, srdMovement, { leftFeet: 30, threats }, rules);

  test('names the creature whose reach it leaves, and costs the same', () => {
    expect(plan({ x: 1, y: 4 })).toMatchObject({ kind: 'go', cost: 15, provokes: ['Goblin'] });
  });

  test('says nothing of a walk that stays in reach, or that is not provoked by the creature', () => {
    expect(plan({ x: 3, y: 1 })).not.toHaveProperty('provokes');
    expect(plan({ x: 1, y: 4 }, [])).not.toHaveProperty('provokes');
  });

  test('says nothing of a creature the board does not show, and nothing without the rules or out of a turn', () => {
    expect(plan({ x: 1, y: 4 }, [{ tokenId: 'unseen', reachFeet: 5 }])).not.toHaveProperty(
      'provokes',
    );
    expect(
      planMove(view({ tokens }), me, { x: 1, y: 4 }, srdMovement, { leftFeet: 30, threats: near }),
    ).not.toHaveProperty('provokes');
    expect(planMove(view({ tokens }), me, { x: 1, y: 4 }, srdMovement)).not.toHaveProperty(
      'provokes',
    );
  });

  test('a step asks it as a walk does', () => {
    const step = planStep(
      view({ tokens }),
      me,
      { dx: 0, dy: 1 },
      srdMovement,
      { leftFeet: 30, threats: near },
      srdCombat,
    );
    expect(step).not.toHaveProperty('provokes');
    const tall = [boardToken({ ...me, y: 2, x: 1 }), boardToken({ ...goblin, x: 2, y: 3 })];
    const away = planStep(
      view({ tokens: tall }),
      tall[0] as never,
      { dx: 0, dy: -1 },
      srdMovement,
      { leftFeet: 30, threats: near },
      srdCombat,
    );
    expect(away).toMatchObject({ kind: 'go', provokes: ['Goblin'] });
  });
});

describe('planning a move in the turn of a combat', () => {
  const turn = (leftFeet: number, threats: { tokenId: string; reachFeet: number }[] = []) => ({
    leftFeet,
    threats,
  });

  test('the budget is what is left of the turn, not the speed', () => {
    const plan = planMove(view(), me, { x: 3, y: 1 }, srdMovement, turn(10));
    expect(plan).toMatchObject({ kind: 'go', cost: 10 });
    expect(plan).not.toHaveProperty('left');
  });

  test('a route that costs more than what is left is far, and says what is left', () => {
    const plan = planMove(view(), me, { x: 3, y: 1 }, srdMovement, turn(9));
    expect(plan).toMatchObject({ kind: 'far', cost: 10, left: 9 });
  });

  test('a creature with a longer speed than what is left does not reach', () => {
    const plan = planMove(view(), me, { x: 4, y: 1 }, srdMovement, turn(0));
    expect(plan).toMatchObject({ kind: 'far', left: 0 });
  });

  test('a route that is far out of a combat tells nothing of the turn', () => {
    const map = { ...openMap(12, 8), fog: false };
    expect(planMove(view({ map }), me, { x: 9, y: 1 }, srdMovement)).not.toHaveProperty('left');
  });

  test('a prone creature has to stand up first', () => {
    const prone = boardToken({ ...me, conditions: ['prone'] });
    expect(
      planMove(view({ tokens: [prone] }), prone, { x: 3, y: 1 }, srdMovement, turn(30)),
    ).toStrictEqual({ kind: 'prone' });
  });

  test('a prone creature out of a combat walks as it did', () => {
    const prone = boardToken({ ...me, conditions: ['prone'] });
    expect(planMove(view({ tokens: [prone] }), prone, { x: 3, y: 1 }, srdMovement)).toMatchObject({
      kind: 'go',
    });
  });

  test('a prone creature dropped where it is, or where nothing leads, is not told to stand', () => {
    const prone = boardToken({ ...me, conditions: ['prone'] });
    const at = view({ tokens: [prone] });
    expect(planMove(at, prone, { x: 1, y: 1 }, srdMovement, turn(30))).toStrictEqual({
      kind: 'stay',
    });
    expect(planMove(at, prone, { x: 9, y: 1 }, srdMovement, turn(30))).toStrictEqual({
      kind: 'blocked',
    });
  });

  test('a step counts the turn as well', () => {
    expect(planStep(view(), me, { dx: 1, dy: 0 }, srdMovement, turn(5))).toMatchObject({
      kind: 'go',
    });
    expect(planStep(view(), me, { dx: 1, dy: 0 }, srdMovement, turn(0))).toMatchObject({
      kind: 'far',
      left: 0,
    });
    const prone = boardToken({ ...me, conditions: ['prone'] });
    expect(
      planStep(view({ tokens: [prone] }), prone, { dx: 1, dy: 0 }, srdMovement, turn(30)),
    ).toStrictEqual({ kind: 'prone' });
  });
});

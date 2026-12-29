import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { Cell } from '../../../src/domain/board/edges';
import type { ActContext } from '../../../src/server/combat/actContext';
import { spotsWhere } from '../../../src/server/combat/castTargets';
import { openMap, withWall } from '../../domain/board/moveFixtures';
import { boardToken } from '../board/boardFixtures';

const caster = boardToken({ id: 'caster', x: 5, y: 5 });
const contextOf = (others: BoardToken[], map = openMap(30, 30)): ActContext =>
  ({
    state: { board: { map, tokens: [caster, ...others] } },
    member: { token: caster },
  }) as unknown as ActContext;
const places = (cells: readonly Cell[]) => cells.map(({ x, y }) => `${x},${y}`).sort();

describe('the cells from which something works', () => {
  test('are the free ones within reach of its walk', () => {
    const taken = boardToken({ id: 'other', x: 4, y: 4 });
    expect(places(spotsWhere(contextOf([taken]), 5, 99, () => true))).toStrictEqual(
      ['5,5', '5,4', '6,4', '4,5', '6,5', '4,6', '5,6', '6,6'].sort(),
    );
  });

  test('are the nearest, and no more than asked for', () => {
    const works = ({ member }: ActContext) => member.token.x === 5 && member.token.y > 5;
    expect(spotsWhere(contextOf([]), 30, 2, works)).toStrictEqual([
      { x: 5, y: 6 },
      { x: 5, y: 7 },
    ]);
  });

  describe('beside a foe', () => {
    const foe = boardToken({
      id: 'foe',
      side: 'foe',
      visibleToParty: true,
      characterId: null,
      x: 6,
      y: 4,
      hpCurrent: 7,
      hpMax: 7,
    });
    const first = (other: Partial<BoardToken>) =>
      spotsWhere(contextOf([{ ...foe, ...other }]), 5, 4, () => true);
    const byIt = ['5,4', '5,5', '6,5'];

    test('are first those that do not leave its side', () => {
      expect(places(first({}).slice(0, 3))).toStrictEqual(byIt);
      expect(places(first({}))).toHaveLength(4);
    });

    test.each([
      ['is of the group', { side: 'party' as const }],
      ['nobody sees', { hidden: true }],
      ['has fallen', { hpCurrent: 0, hpMax: 7 }],
      ['is not at its side', { x: 7, y: 3 }],
    ])('do not mind one that %s', (_, other) => {
      expect(places(first(other).slice(0, 3))).not.toStrictEqual(byIt);
    });
  });

  test('are only the nearest with a foe that is not beside it', () => {
    const foe = {
      side: 'foe',
      visibleToParty: true,
      characterId: null,
      hpCurrent: 7,
      hpMax: 7,
    } as const;
    const far = boardToken({ ...foe, id: 'foe', x: 7, y: 3 });
    const all = (others: BoardToken[]) => spotsWhere(contextOf(others), 5, 99, () => true);
    expect(all([far])).toStrictEqual(all([]));
  });

  test('are tried with the caster standing there, and nowhere else', () => {
    const ids: string[][] = [];
    spotsWhere(contextOf([boardToken({ id: 'other', x: 9, y: 9 })]), 5, 1, ({ state, member }) => {
      const here = state.board.tokens.filter(
        ({ x, y }) => x === member.token.x && y === member.token.y,
      );
      ids.push(
        here.map(({ id }) => id),
        state.board.tokens.map(({ id }) => id).sort(),
      );
      return true;
    });
    expect(ids).toStrictEqual([['caster'], ['caster', 'other']]);
  });

  test('are not looked for behind a wall', () => {
    const map = withWall(openMap(30, 30), { x: 5, y: 5 }, { x: 6, y: 5 });
    expect(places(spotsWhere(contextOf([], map), 5, 99, () => true))).not.toContain('6,5');
  });

  test('are looked for in no more than sixty', () => {
    let tried = 0;
    spotsWhere(contextOf([]), 60, 1, () => {
      tried += 1;
      return false;
    });
    expect(tried).toBe(60);
  });
});

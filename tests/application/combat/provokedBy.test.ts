import { describe, expect, test } from 'vitest';
import { provokedBy } from '../../../src/application/combat/provokedBy';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { boardToken } from '../../server/board/boardFixtures';

const walker = boardToken({ id: 'w', x: 1, y: 1, side: 'party' });
const goblin = boardToken({ id: 'g', label: 'Goblin', x: 2, y: 1, side: 'foe' });
const orc = boardToken({ id: 'o', label: 'Orco', x: 4, y: 1, side: 'foe' });
const threats = [
  { tokenId: 'g', reachFeet: 5 },
  { tokenId: 'o', reachFeet: 5 },
];
const run = (path: [number, number][], seen = [walker, goblin, orc], told = threats) =>
  provokedBy(
    walker,
    path.map(([x, y]) => ({ x, y })),
    told,
    seen,
    5,
    srdCombat,
  );

describe('the creatures a walk would provoke', () => {
  test('are those whose reach it leaves, in the order of the path, each once', () => {
    expect(
      run([
        [1, 2],
        [1, 3],
        [2, 4],
        [3, 4],
        [4, 3],
      ]),
    ).toStrictEqual(['Goblin']);
    expect(
      run([
        [2, 2],
        [3, 2],
        [4, 2],
        [5, 2],
        [6, 2],
        [7, 2],
      ]),
    ).toStrictEqual(['Goblin', 'Orco']);
  });

  test('are none for a walk that stays inside the reach, or that never was inside it', () => {
    expect(run([[2, 2]])).toStrictEqual([]);
    expect(run([[1, 0]])).toStrictEqual([]);
    expect(run([[3, 1]])).toStrictEqual([]);
    expect(
      run([
        [0, 1],
        [0, 2],
      ]),
    ).toStrictEqual(['Goblin']);
    expect(run([])).toStrictEqual([]);
  });

  test('count the cells of a large creature, the walker as much as the one that reacts', () => {
    const big = { ...walker, size: 2 };
    expect(
      provokedBy(
        big,
        [
          { x: 1, y: 3 },
          { x: 1, y: 4 },
        ],
        [{ tokenId: 'g', reachFeet: 5 }],
        [big, goblin],
        5,
        srdCombat,
      ),
    ).toStrictEqual(['Goblin']);
  });

  test('name a creature once, however many times the walk leaves its reach', () => {
    expect(
      run([
        [1, 2],
        [1, 3],
        [1, 2],
        [1, 3],
      ]),
    ).toStrictEqual(['Goblin']);
  });

  test('leave out a creature that is not on the board of the viewer', () => {
    expect(run([[1, 3]], [walker, goblin], threats)).toStrictEqual(['Goblin']);
    expect(run([[1, 3]], [walker], threats)).toStrictEqual([]);
  });

  test('count feet and not cells: a creature with a reach of 10 feet reaches two cells', () => {
    expect(
      provokedBy(
        walker,
        [
          { x: 1, y: 2 },
          { x: 1, y: 3 },
          { x: 1, y: 4 },
        ],
        [{ tokenId: 'g', reachFeet: 10 }],
        [walker, goblin],
        5,
        srdCombat,
      ),
    ).toStrictEqual(['Goblin']);
    expect(
      provokedBy(
        walker,
        [{ x: 1, y: 2 }],
        [{ tokenId: 'g', reachFeet: 10 }],
        [walker, goblin],
        5,
        srdCombat,
      ),
    ).toStrictEqual([]);
  });
});

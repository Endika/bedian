import { describe, expect, test } from 'vitest';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { clearLine, distanceFeet, hostileNearby } from '../../../src/server/combat/reach';
import { openMap, withDiagonal, withEdge, withWall } from '../../domain/board/moveFixtures';
import { boardToken } from '../board/boardFixtures';

const at = (x: number, y: number, size = 1) => ({ x, y, size });
const MAP = openMap(10, 10);

describe('the distance between two creatures', () => {
  test.each([
    [at(0, 0), at(1, 0), 5],
    [at(0, 0), at(0, 1), 5],
    [at(0, 0), at(1, 1), 5],
    [at(0, 0), at(3, 1), 15],
    [at(2, 5), at(0, 0), 25],
    [at(4, 4), at(4, 4), 0],
  ])('%j to %j is %i feet', (from, to, feet) => {
    expect(distanceFeet(MAP, from, to)).toBe(feet);
    expect(distanceFeet(MAP, to, from)).toBe(feet);
  });

  test('is the nearest cells of a large creature, from any side', () => {
    const large = at(2, 2, 2);
    expect(distanceFeet(MAP, large, at(4, 2))).toBe(5);
    expect(distanceFeet(MAP, large, at(4, 4))).toBe(5);
    expect(distanceFeet(MAP, large, at(1, 3))).toBe(5);
    expect(distanceFeet(MAP, large, at(6, 3))).toBe(15);
    expect(distanceFeet(MAP, large, at(2, 2))).toBe(0);
  });

  test('counts a cell for the feet it has', () => {
    expect(distanceFeet({ cellFeet: 10 }, at(0, 0), at(2, 0))).toBe(20);
  });
});

describe('the line between two creatures', () => {
  const across = withWall(MAP, { x: 3, y: 2 }, { x: 3, y: 3 });

  test('is clear on open ground', () => {
    expect(clearLine(MAP, at(0, 0), at(9, 9))).toBe(true);
    expect(clearLine(MAP, at(1, 1), at(2, 1))).toBe(true);
  });

  test('is cut by a wall between two cells that touch', () => {
    expect(clearLine(across, at(3, 2), at(3, 3))).toBe(false);
    expect(clearLine(across, at(3, 3), at(3, 2))).toBe(false);
    expect(clearLine(across, at(2, 2), at(2, 3))).toBe(true);
  });

  test('is cut by a closed or locked door, and by a secret one, but not by an open one or a window', () => {
    const edge = (kind: object) => withEdge(MAP, { x: 3, y: 2 }, { x: 3, y: 3 }, kind as never);
    expect(clearLine(edge({ kind: 'door', state: 'closed' }), at(3, 2), at(3, 3))).toBe(false);
    expect(clearLine(edge({ kind: 'door', state: 'locked' }), at(3, 2), at(3, 3))).toBe(false);
    expect(clearLine(edge({ kind: 'secretDoor', state: 'open' }), at(3, 2), at(3, 3))).toBe(false);
    expect(clearLine(edge({ kind: 'door', state: 'open' }), at(3, 2), at(3, 3))).toBe(true);
    expect(clearLine(edge({ kind: 'window' }), at(3, 2), at(3, 3))).toBe(true);
  });

  test('is cut by a diagonal wall in the way', () => {
    const diagonal = withDiagonal(MAP, { x: 4, y: 4 }, 'backslash');
    expect(clearLine(diagonal, at(3, 4), at(5, 4))).toBe(false);
  });

  test('is clear when any cell of a large creature sees any cell of the other', () => {
    const walled = withWall(MAP, { x: 3, y: 3 }, { x: 4, y: 3 });
    expect(clearLine(walled, at(3, 3), at(5, 3))).toBe(false);
    expect(clearLine(walled, at(2, 2, 2), at(5, 3))).toBe(true);
    expect(clearLine(walled, at(5, 3), at(2, 2, 2))).toBe(true);
  });
});

describe('a hostile creature nearby', () => {
  const me = boardToken({ id: 'me', side: 'party', x: 5, y: 5 });
  const foe = (over: object = {}) =>
    boardToken({
      id: 'foe',
      side: 'foe',
      ownerId: null,
      x: 6,
      y: 5,
      hpCurrent: 4,
      hpMax: 4,
      ...over,
    });
  const near = (...others: ReturnType<typeof foe>[]) =>
    hostileNearby(MAP, me, [me, ...others], srdCombat);

  test('is a foe that is up, within 5 feet, of the other side', () => {
    expect(near(foe())).toBe(true);
    expect(near(foe({ x: 6, y: 6 }))).toBe(true);
    expect(near(foe({ x: 7, y: 5 }))).toBe(false);
  });

  test('is not oneself, a friend, the scenery or a copy', () => {
    expect(near()).toBe(false);
    expect(near(foe({ side: 'party' }))).toBe(false);
    expect(near(foe({ side: 'neutral' }))).toBe(false);
    expect(near(foe({ side: 'ambient' }))).toBe(false);
    expect(near(foe({ copyOf: 'real' }))).toBe(false);
  });

  test('is not one that is down or cannot act', () => {
    expect(near(foe({ hpCurrent: 0 }))).toBe(false);
    expect(near(foe({ conditions: ['incapacitated'] }))).toBe(false);
    expect(near(foe({ conditions: ['stunned'] }))).toBe(false);
    expect(near(foe({ conditions: ['poisoned'] }))).toBe(true);
  });

  test('is a party creature to a foe', () => {
    const orc = boardToken({ id: 'orc', side: 'foe', ownerId: null, x: 5, y: 5 });
    const hero = boardToken({ id: 'hero', side: 'party', x: 4, y: 5 });
    expect(hostileNearby(MAP, orc, [orc, hero], srdCombat)).toBe(true);
    const friend = boardToken({ id: 'pal', side: 'foe', ownerId: null, x: 4, y: 5 });
    expect(hostileNearby(MAP, orc, [orc, friend], srdCombat)).toBe(false);
  });

  test('asks the rules about the creature as it stands, with its speed and one attack', () => {
    const asked: unknown[] = [];
    const policy = {
      ...srdCombat,
      allowance: (...args: Parameters<typeof srdCombat.allowance>) => {
        asked.push(args);
        return srdCombat.allowance(...args);
      },
    };
    hostileNearby(
      MAP,
      me,
      [me, foe({ speedFeet: 40, conditions: ['poisoned'], exhaustion: 2 })],
      policy,
    );
    expect(asked).toStrictEqual([
      [
        { speedFeet: 40, attacksPerAction: 1 },
        { conditions: ['poisoned'], exhaustion: 2, dodging: false },
      ],
    ]);
  });

  test('is not the scenery either to a foe, which looks to the party', () => {
    const orc = boardToken({ id: 'orc', side: 'foe', ownerId: null, x: 5, y: 5 });
    const statue = boardToken({ id: 'statue', side: 'ambient', ownerId: null, x: 4, y: 5 });
    expect(hostileNearby(MAP, orc, [orc, statue], srdCombat)).toBe(false);
  });
});

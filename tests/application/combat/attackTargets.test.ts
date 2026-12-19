import { describe, expect, test } from 'vitest';
import { distanceFeet, targetChoices } from '../../../src/application/combat/attackTargets';
import { boardToken } from '../../server/board/boardFixtures';

const at = (id: string, x: number, y: number, extra = {}) =>
  boardToken({ id, x, y, label: id, ...extra });

describe('the distance between two creatures', () => {
  test('is five feet for the next cell, and none for the same cells', () => {
    expect(distanceFeet(at('a', 1, 1), at('b', 2, 1))).toBe(5);
    expect(distanceFeet(at('a', 1, 1), at('b', 1, 1))).toBe(0);
  });

  test('costs the same along a diagonal, whichever way is longer', () => {
    expect(distanceFeet(at('a', 1, 1), at('b', 4, 4))).toBe(15);
    expect(distanceFeet(at('a', 1, 1), at('b', 4, 2))).toBe(15);
    expect(distanceFeet(at('a', 1, 1), at('b', 2, 5))).toBe(20);
  });

  test('is the same both ways', () => {
    expect(distanceFeet(at('b', 4, 2), at('a', 1, 1))).toBe(15);
    expect(distanceFeet(at('b', 2, 5), at('a', 1, 1))).toBe(20);
  });

  test('is counted from the nearest cell of a big creature, on either side', () => {
    expect(distanceFeet(at('a', 1, 1, { size: 2 }), at('b', 4, 1))).toBe(10);
    expect(distanceFeet(at('b', 5, 1), at('a', 2, 1, { size: 2 }))).toBe(10);
    expect(distanceFeet(at('a', 1, 1, { size: 2 }), at('b', 3, 1))).toBe(5);
    expect(distanceFeet(at('a', 1, 1, { size: 2 }), at('b', 2, 2))).toBe(0);
  });

  test('is counted from the nearest cell of a big creature above or below as well', () => {
    expect(distanceFeet(at('a', 1, 1, { size: 2 }), at('b', 1, 4))).toBe(10);
    expect(distanceFeet(at('b', 1, 5), at('a', 1, 2, { size: 2 }))).toBe(10);
  });
});

describe('the creatures that may be attacked', () => {
  const me = at('me', 1, 1, { side: 'party' });
  const orc = at('orc', 4, 1, { side: 'foe', label: 'Orco' });
  const wolf = at('wolf', 2, 1, { side: 'foe', label: 'Lobo' });

  test('are the foes in view for the party, the nearest first, with how far each is', () => {
    expect(targetChoices(me, [me, orc, wolf], 'm')).toStrictEqual([
      { id: 'wolf', name: 'Lobo', label: 'Lobo, a 1,5 m', feet: 5 },
      { id: 'orc', name: 'Orco', label: 'Orco, a 4,5 m', feet: 15 },
    ]);
    expect(targetChoices(me, [orc], 'ft')[0]?.label).toBe('Orco, a 15 pies');
  });

  test('are the party for a foe', () => {
    const ally = at('ally', 3, 3, { side: 'party', label: 'Aria' });
    expect(targetChoices(orc, [me, orc, wolf, ally], 'ft').map(({ id }) => id)).toStrictEqual([
      'ally',
      'me',
    ]);
  });

  test('are not the neutral, the scenery, nor the creature itself', () => {
    const friend = at('friend', 2, 2, { side: 'neutral' });
    const wall = at('wall', 3, 2, { side: 'ambient' });
    expect(targetChoices(me, [me, friend, wall], 'm')).toStrictEqual([]);
  });

  test('are not the ones that are down, by state or by hit points', () => {
    const byState = at('s', 2, 1, { side: 'foe', hpState: 'down' });
    const byPoints = at('p', 2, 2, { side: 'foe', hpCurrent: 0, hpMax: 9 });
    const below = at('b', 2, 3, { side: 'foe', hpCurrent: -3, hpMax: 9 });
    const standing = at('ok', 3, 3, { side: 'foe', hpCurrent: 1, hpMax: 9, hpState: 'bloodied' });
    expect(
      targetChoices(me, [byState, byPoints, below, standing], 'm').map(({ id }) => id),
    ).toStrictEqual(['ok']);
  });

  test('are ordered by name when they are as far', () => {
    const a = at('a', 2, 1, { side: 'foe', label: 'Ánade' });
    const b = at('b', 1, 2, { side: 'foe', label: 'Búho' });
    expect(targetChoices(me, [b, a], 'm').map(({ name }) => name)).toStrictEqual(['Ánade', 'Búho']);
    expect(targetChoices(me, [a, b], 'm').map(({ name }) => name)).toStrictEqual(['Ánade', 'Búho']);
  });
});

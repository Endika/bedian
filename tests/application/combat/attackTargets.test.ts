import { describe, expect, test } from 'vitest';
import { distanceFeet, targetChoices } from '../../../src/application/combat/attackTargets';
import { boardToken } from '../../server/board/boardFixtures';

const at = (id: string, x: number, y: number, extra = {}) =>
  boardToken({ id, x, y, label: id, ...extra });

describe('the distance between two creatures', () => {
  test('is five feet for the next cell, and none for the same cells', () => {
    expect(distanceFeet(at('a', 1, 1), at('b', 2, 1), 5)).toBe(5);
    expect(distanceFeet(at('a', 1, 1), at('b', 1, 1), 5)).toBe(0);
  });

  test('costs the same along a diagonal, whichever way is longer', () => {
    expect(distanceFeet(at('a', 1, 1), at('b', 4, 4), 5)).toBe(15);
    expect(distanceFeet(at('a', 1, 1), at('b', 4, 2), 5)).toBe(15);
    expect(distanceFeet(at('a', 1, 1), at('b', 2, 5), 5)).toBe(20);
  });

  test('is the same both ways', () => {
    expect(distanceFeet(at('b', 4, 2), at('a', 1, 1), 5)).toBe(15);
    expect(distanceFeet(at('b', 2, 5), at('a', 1, 1), 5)).toBe(20);
  });

  test('is counted from the nearest cell of a big creature, on either side', () => {
    expect(distanceFeet(at('a', 1, 1, { size: 2 }), at('b', 4, 1), 5)).toBe(10);
    expect(distanceFeet(at('b', 5, 1), at('a', 2, 1, { size: 2 }), 5)).toBe(10);
    expect(distanceFeet(at('a', 1, 1, { size: 2 }), at('b', 3, 1), 5)).toBe(5);
    expect(distanceFeet(at('a', 1, 1, { size: 2 }), at('b', 2, 2), 5)).toBe(0);
  });

  test('is counted from the nearest cell of a big creature above or below as well', () => {
    expect(distanceFeet(at('a', 1, 1, { size: 2 }), at('b', 1, 4), 5)).toBe(10);
    expect(distanceFeet(at('b', 1, 5), at('a', 1, 2, { size: 2 }), 5)).toBe(10);
  });
});

describe('the creatures that may be attacked', () => {
  const me = at('me', 1, 1, { side: 'party' });
  const orc = at('orc', 4, 1, { side: 'foe', label: 'Orco' });
  const wolf = at('wolf', 2, 1, { side: 'foe', label: 'Lobo' });

  test('are the foes in view for the party, the nearest first, with how far each is', () => {
    expect(targetChoices(me, [me, orc, wolf], 'm', 5)).toStrictEqual([
      { id: 'wolf', name: 'Lobo', label: 'Lobo, a 1,5 m', feet: 5, allied: false },
      { id: 'orc', name: 'Orco', label: 'Orco, a 4,5 m', feet: 15, allied: false },
    ]);
    expect(targetChoices(me, [orc], 'ft', 5)[0]?.label).toBe('Orco, a 15 pies');
  });

  test('are the party for a foe, and its own side last', () => {
    const ally = at('ally', 3, 3, { side: 'party', label: 'Aria' });
    expect(targetChoices(orc, [me, orc, wolf, ally], 'ft', 5).map(({ id }) => id)).toStrictEqual([
      'ally',
      'me',
      'wolf',
    ]);
  });

  test('are the neutral after the hostile, in words, and the own side last, in words, each nearest first', () => {
    const friend = at('friend', 2, 2, { side: 'neutral', label: 'Mercader' });
    const near = at('near', 1, 2, { side: 'neutral', label: 'Gato' });
    const buddy = at('buddy', 1, 3, { side: 'party', label: 'Aria' });
    const found = targetChoices(me, [buddy, friend, near, orc], 'm', 5);
    expect(found.map(({ id }) => id)).toStrictEqual(['orc', 'near', 'friend', 'buddy']);
    expect(found.map(({ label }) => label)).toStrictEqual([
      'Orco, a 4,5 m',
      'Gato (Neutral), a 1,5 m',
      'Mercader (Neutral), a 1,5 m',
      'Aria (De tu bando), a 3 m',
    ]);
    expect(found.map(({ allied }) => allied)).toStrictEqual([false, false, false, true]);
  });

  test('are not the scenery, nor the creature itself', () => {
    const wall = at('wall', 3, 2, { side: 'ambient' });
    expect(targetChoices(me, [me, wall], 'm', 5)).toStrictEqual([]);
  });

  test('are as far as the feet of a cell of the map say', () => {
    expect(targetChoices(me, [orc], 'ft', 10)[0]?.feet).toBe(30);
    expect(distanceFeet(me, orc, 10)).toBe(30);
  });

  test('are not the ones that are down, by state or by hit points', () => {
    const byState = at('s', 2, 1, { side: 'foe', hpState: 'down' });
    const byPoints = at('p', 2, 2, { side: 'foe', hpCurrent: 0, hpMax: 9 });
    const below = at('b', 2, 3, { side: 'foe', hpCurrent: -3, hpMax: 9 });
    const standing = at('ok', 3, 3, { side: 'foe', hpCurrent: 1, hpMax: 9, hpState: 'bloodied' });
    expect(
      targetChoices(me, [byState, byPoints, below, standing], 'm', 5).map(({ id }) => id),
    ).toStrictEqual(['ok']);
  });

  test('are ordered by name when they are as far', () => {
    const a = at('a', 2, 1, { side: 'foe', label: 'Ánade' });
    const b = at('b', 1, 2, { side: 'foe', label: 'Búho' });
    expect(targetChoices(me, [b, a], 'm', 5).map(({ name }) => name)).toStrictEqual([
      'Ánade',
      'Búho',
    ]);
    expect(targetChoices(me, [a, b], 'm', 5).map(({ name }) => name)).toStrictEqual([
      'Ánade',
      'Búho',
    ]);
  });
});

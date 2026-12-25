import { describe, expect, test } from 'vitest';
import {
  distanceFeet,
  targetChoices,
  touchChoices,
} from '../../../src/application/combat/attackTargets';
import { boardToken } from '../../server/board/boardFixtures';

const at = (id: string, x: number, y: number, extra = {}) =>
  boardToken({ id, x, y, label: id, ...extra });

describe('the distance between two creatures', () => {
  test('is five feet for the next cell, and none for the same cells', () => {
    expect(distanceFeet(at('a', 1, 1), at('b', 2, 1), 5)).toBe(5);
    expect(distanceFeet(at('a', 1, 1), at('b', 1, 1), 5)).toBe(0);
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
      'Aria (Mismo bando), a 3 m',
    ]);
    expect(found.map(({ allied }) => allied)).toStrictEqual([false, false, false, true]);
  });

  test('are not the scenery, nor the creature itself', () => {
    const wall = at('wall', 3, 2, { side: 'ambient' });
    expect(targetChoices(me, [me, wall], 'm', 5)).toStrictEqual([]);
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
});

describe('those a feature may touch', () => {
  const hurt = { side: 'party', hpCurrent: 3, hpMax: 10 } as const;
  const me = at('me', 1, 1, hurt);
  const near = at('near', 2, 1, { ...hurt, label: 'Bran' });
  const ids = (tokens: Parameters<typeof touchChoices>[1], needs: 'hurt' | 'poisoned' = 'hurt') =>
    touchChoices(me, tokens, 5, needs).map(({ id }) => id);

  test('are itself first and then who is beside it, with the hit points when they are known', () => {
    const unknown = at('who', 0, 0, { side: 'neutral', label: 'Zoe', hpCurrent: null });
    expect(touchChoices(me, [unknown, near, me], 5, 'hurt')).toStrictEqual([
      { id: 'me', name: 'me', label: 'me (3/10 PG)', feet: 0, allied: true },
      { id: 'near', name: 'Bran', label: 'Bran (3/10 PG)', feet: 5, allied: true },
      { id: 'who', name: 'Zoe', label: 'Zoe', feet: 5, allied: true },
    ]);
  });

  test('come in the same order whatever the one they are given in', () => {
    const who = at('who', 0, 0, { ...hurt, side: 'neutral', label: 'Zoe' });
    for (const tokens of [
      [me, near, who],
      [near, me, who],
      [who, near, me],
      [near, who, me],
    ]) {
      expect(ids(tokens)).toStrictEqual(['me', 'near', 'who']);
    }
  });

  test('show no hit points when one of the two numbers is not known', () => {
    const labels = (extra: object) =>
      touchChoices(me, [at('who', 0, 0, { side: 'party', label: 'Zoe', ...extra })], 5, 'hurt').map(
        ({ label }) => label,
      );
    expect(labels({ hpCurrent: 3, hpMax: null })).toStrictEqual(['Zoe']);
    expect(labels({ hpCurrent: null, hpMax: 10 })).toStrictEqual(['Zoe']);
  });

  test('are no foe, nor scenery, nor the dead, nor who is far or whole', () => {
    const foe = at('foe', 2, 2, { ...hurt, side: 'foe' });
    const statue = at('statue', 2, 0, { ...hurt, side: 'ambient' });
    const dead = at('dead', 0, 1, {
      ...hurt,
      hpCurrent: 0,
      characterId: 'ch',
      deathSaves: { successes: 0, failures: 3, stable: false },
    });
    const far = at('far', 3, 1, hurt);
    const whole = at('whole', 1, 2, { ...hurt, hpCurrent: 10 });
    expect(ids([foe, statue, dead, far, whole, near])).toStrictEqual(['near']);
  });

  test('are the poisoned ones, for what cures a poison', () => {
    const sick = at('sick', 1, 2, { side: 'party', conditions: ['poisoned'] });
    expect(ids([me, near, sick], 'poisoned')).toStrictEqual(['sick']);
  });
});

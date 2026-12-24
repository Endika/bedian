import { describe, expect, test } from 'vitest';
import { isUp, vitalOf } from '../../../src/server/combat/standing';
import { boardToken } from '../board/boardFixtures';

const character = (hp: number | null, deathSaves = { successes: 0, failures: 0, stable: false }) =>
  boardToken({ characterId: 'ch', hpCurrent: hp, hpMax: 10, deathSaves });

describe('how a token stands', () => {
  test('is read by the rules as a vital with its saves', () => {
    expect(vitalOf(character(0, { successes: 1, failures: 2, stable: false }))).toStrictEqual({
      hitPoints: 0,
      temporaryHitPoints: 0,
      deathSuccesses: 1,
      deathFailures: 2,
      status: 'dying',
    });
    expect(vitalOf(character(6)).hitPoints).toBe(6);
    expect(vitalOf(character(null)).hitPoints).toBe(0);
  });
});

describe('who may fight', () => {
  const carrying = (side: 'foe' | 'party', conditions: string[], hpCurrent = 5) =>
    isUp(boardToken({ side, conditions, hpCurrent, hpMax: 10 }));

  test('is not a foe that has fallen or surrendered', () => {
    expect(carrying('foe', ['prone'])).toBe(true);
    expect(carrying('foe', [], 0)).toBe(false);
    expect(carrying('foe', ['prone', 'surrendered'])).toBe(false);
  });

  test('is anybody of the party on their feet: only foes surrender', () => {
    expect(carrying('party', ['surrendered'])).toBe(true);
  });
});

import { describe, expect, test } from 'vitest';
import { isDying, isUp, vitalOf } from '../../../src/server/combat/standing';
import { boardToken } from '../board/boardFixtures';

const character = (hp: number | null, deathSaves = { successes: 0, failures: 0, stable: false }) =>
  boardToken({ characterId: 'ch', hpCurrent: hp, hpMax: 10, deathSaves });
const creature = (hp: number | null) =>
  boardToken({ side: 'foe', characterId: null, hpCurrent: hp, hpMax: 10 });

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

  test('says who is up and who is dying: only a character is', () => {
    expect(isUp(character(3))).toBe(true);
    expect(isUp(character(0))).toBe(false);
    expect(isDying(character(0))).toBe(true);
    expect(isDying(character(3))).toBe(false);
    expect(isDying(creature(0))).toBe(false);
  });
});

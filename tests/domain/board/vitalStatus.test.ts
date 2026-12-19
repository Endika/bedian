import { describe, expect, test } from 'vitest';
import { canFight, statusOf } from '../../../src/domain/board/vitalStatus';
import { boardToken } from '../../server/board/boardFixtures';

const character = (hp: number | null, deathSaves = { successes: 0, failures: 0, stable: false }) =>
  boardToken({ characterId: 'ch', hpCurrent: hp, hpMax: 10, deathSaves });
const creature = (hp: number | null) =>
  boardToken({ side: 'foe', characterId: null, hpCurrent: hp, hpMax: 10 });

describe('how a token stands', () => {
  test('is up with hit points, or with none to count', () => {
    expect(statusOf(character(1))).toBe('up');
    expect(statusOf(character(null))).toBe('up');
    expect(statusOf(creature(1))).toBe('up');
    expect(statusOf(creature(null))).toBe('up');
  });

  test('is down for a creature at 0, below it too', () => {
    expect(statusOf(creature(0))).toBe('down');
    expect(statusOf(creature(-4))).toBe('down');
  });

  test('is dying for a character at 0, and stable once it is', () => {
    expect(statusOf(character(0))).toBe('dying');
    expect(statusOf(character(0, { successes: 3, failures: 1, stable: true }))).toBe('stable');
  });

  test('is dead at three failed death saves, whatever else', () => {
    expect(statusOf(character(0, { successes: 0, failures: 3, stable: false }))).toBe('dead');
    expect(statusOf(character(5, { successes: 0, failures: 3, stable: false }))).toBe('dead');
    expect(statusOf(character(0, { successes: 0, failures: 2, stable: false }))).toBe('dying');
  });

  test('never counts death saves for a creature that is not a character', () => {
    const deathSaves = { successes: 0, failures: 3, stable: false };
    expect(statusOf({ ...creature(5), deathSaves })).toBe('up');
    expect(statusOf({ ...creature(0), deathSaves })).toBe('down');
  });

  test('lets fight whoever is not fallen nor dead', () => {
    expect([character(1), character(0), creature(null)].map(canFight)).toStrictEqual([
      true,
      true,
      true,
    ]);
    expect(canFight(creature(0))).toBe(false);
    expect(canFight(character(0, { successes: 0, failures: 3, stable: false }))).toBe(false);
  });
});

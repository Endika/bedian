import { describe, expect, test } from 'vitest';
import { TABLE_LOG_LIMIT } from '../../../src/application/dice/DiceGateway';
import { mayReadSecret, mergeTableLog, unseenRolls } from '../../../src/application/dice/tableLog';
import { rollMessage, sealedMessage } from '../../ui/dice/fixtures';

const at = (minute: number) => `2026-12-14T10:${String(minute).padStart(2, '0')}:00.000Z`;

describe('mergeTableLog', () => {
  test('puts the newest roll first, whoever held it', () => {
    const merged = mergeTableLog(
      [rollMessage({ id: 'old', createdAt: at(1) })],
      [rollMessage({ id: 'new', createdAt: at(2) })],
      'user-1',
    );
    expect(merged.map((roll) => roll.id)).toStrictEqual(['new', 'old']);
  });

  test('replaces a sealed roll with the revealed row of the same id', () => {
    const sealed = sealedMessage({ id: 'r', createdAt: at(1) });
    const revealed = rollMessage({ id: 'r', createdAt: at(1), visibility: 'gm' });
    expect(mergeTableLog([sealed], [revealed], 'user-1')).toStrictEqual([revealed]);
  });

  test('keeps a roll once when it is held and listed', () => {
    const roll = rollMessage({ id: 'r' });
    expect(mergeTableLog([roll], [roll], 'user-1')).toHaveLength(1);
  });

  test("leaves out the roll for oneself of someone else and keeps one's own", () => {
    const mine = sealedMessage({ id: 'mine', visibility: 'self', actorId: 'user-1' });
    const theirs = sealedMessage({ id: 'theirs', visibility: 'self', actorId: 'user-2' });
    const merged = mergeTableLog([], [theirs, mine], 'user-1');
    expect(merged.map((roll) => roll.id)).toStrictEqual(['mine']);
  });

  test('shows the sealed rolls of the gm to everyone', () => {
    const gm = sealedMessage({ id: 'gm', visibility: 'gm', actorId: 'user-2' });
    expect(mergeTableLog([], [gm], 'user-1')).toStrictEqual([gm]);
  });

  test('keeps only as many rolls as the server lists at most', () => {
    const many = Array.from({ length: TABLE_LOG_LIMIT + 1 }, (_, n) =>
      rollMessage({
        id: `r${n}`,
        createdAt: new Date(Date.UTC(2026, 11, 14, 10, n)).toISOString(),
      }),
    );
    const merged = mergeTableLog([], many, 'user-1');
    expect(merged).toHaveLength(TABLE_LOG_LIMIT);
    expect(merged.some((roll) => roll.id === 'r0')).toBe(false);
  });
});

describe('mayReadSecret', () => {
  test('a gm may read a sealed gm roll and a player may not', () => {
    const roll = sealedMessage({ visibility: 'gm', actorId: 'user-2' });
    expect(mayReadSecret(roll, 'user-1', true)).toBe(true);
    expect(mayReadSecret(roll, 'user-1', false)).toBe(false);
  });

  test('only the roller may read a roll for oneself, gm or not', () => {
    const roll = sealedMessage({ visibility: 'self', actorId: 'user-1' });
    expect(mayReadSecret(roll, 'user-1', false)).toBe(true);
    expect(mayReadSecret(roll, 'user-2', true)).toBe(false);
  });

  test('an open roll has nothing to read', () => {
    expect(mayReadSecret(rollMessage({ visibility: 'gm' }), 'user-1', true)).toBe(false);
  });
});

describe('unseenRolls', () => {
  const other = (overrides = {}) =>
    rollMessage({ id: 'x', actorId: 'user-2', createdAt: at(1), ...overrides });

  test('are the rolls that were not listed before', () => {
    const roll = other();
    expect(unseenRolls(new Set(), [roll])).toEqual([roll]);
    expect(unseenRolls(new Set(['x']), [roll])).toEqual([]);
  });

  test('come oldest first, so they are thrown in the order they were made', () => {
    const older = other({ id: 'a', createdAt: at(1) });
    const newer = other({ id: 'b', createdAt: at(2) });
    expect(unseenRolls(new Set(), [newer, older]).map((roll) => roll.id)).toEqual(['a', 'b']);
  });

  test('leave out the ones made with real dice', () => {
    expect(unseenRolls(new Set(), [other({ source: 'physical' })])).toEqual([]);
    expect(unseenRolls(new Set(), [other({ source: 'ai' })])).toHaveLength(1);
  });

  test('keep the rolls of this person too, since a fight is signed by the one who runs it', () => {
    const own = other({ actorId: 'user-1' });
    expect(unseenRolls(new Set(), [own])).toEqual([own]);
  });

  test('keep a sealed roll, which the caller may or may not read', () => {
    const sealed = sealedMessage({ actorId: 'user-2' });
    expect(unseenRolls(new Set(), [sealed])).toEqual([sealed]);
  });
});

import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { Trap } from '../../../src/domain/board/GridMap';
import { hasEffect, trapEffect, trapKeys, trapText } from '../../../src/server/board/trapPlay';
import { boardToken } from './boardFixtures';

const TRAP: Trap = {
  abilityId: 'dex',
  dc: 13,
  damage: '2d10',
  damageTypeId: 'bludgeoning',
  halfOnSuccess: true,
  conditionId: null,
  rearms: false,
};

const MAP = { width: 10 };

describe('what a trap does to the one that goes off in it', () => {
  test('is a saving throw that nobody causes, as the trap says it, named as the zone is', () => {
    expect(trapEffect(MAP, 't1', { name: ' Losa suelta ', cells: [13] }, TRAP)).toStrictEqual({
      kind: 'save',
      tokenId: 't1',
      label: 'Losa suelta',
      abilityId: 'dex',
      dc: 13,
      damage: '2d10',
      damageTypeId: 'bludgeoning',
      halfOnSuccess: true,
      conditionId: null,
    });
    expect(trapEffect(MAP, 't1', { name: '  ', cells: [13] }, TRAP)).toMatchObject({
      label: 'Trampa',
    });
  });

  test('bursts from the middle of its zone when it is one that bursts', () => {
    const chest = { name: 'Cofre', cells: [12, 13, 14] };
    expect(trapEffect(MAP, 't1', chest, { ...TRAP, burstFeet: 10 })).toMatchObject({
      burst: { x: 3, y: 1, feet: 10 },
    });
  });

  test('is anything only when it does damage or gives a condition', () => {
    expect(hasEffect(TRAP)).toBe(true);
    expect(hasEffect({ ...TRAP, damage: null, damageTypeId: null })).toBe(false);
    expect(hasEffect({ ...TRAP, damage: null, damageTypeId: null, conditionId: 'prone' })).toBe(
      true,
    );
  });

  test('is told by its name, or without it when the zone has none', () => {
    const walker = boardToken({ label: 'Aldara' });
    expect(trapText(walker, { name: ' Losa suelta ' })).toBe(
      'Aldara activa una trampa: Losa suelta.',
    );
    expect(trapText(walker, { name: ' ' })).toBe('Aldara activa una trampa.');
  });

  test('is written under keys that are the same every time, and differ by board, zone, count and line', async () => {
    const keys = (board: string, zone: string, count: number) =>
      trapKeys(webCryptoSha256, board, zone, count);
    const first = await keys('b1', 'z1', 1);
    expect(await keys('b1', 'z1', 1)).toStrictEqual(first);
    expect(first.lineKey).not.toBe(first.effectKey);
    const all = [
      first.lineKey,
      first.effectKey,
      ...Object.values(await keys('b2', 'z1', 1)),
      ...Object.values(await keys('b1', 'z2', 1)),
      ...Object.values(await keys('b1', 'z1', 2)),
    ];
    expect(new Set(all).size).toBe(8);
    for (const key of all)
      expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });
});

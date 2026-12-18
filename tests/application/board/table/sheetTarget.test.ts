import { describe, expect, test } from 'vitest';
import { sheetTargetOf } from '../../../../src/application/board/table/sheetTarget';
import { boardToken } from '../../../server/board/boardFixtures';

const gm = { userId: 'gm', isGm: true };
const ana = { userId: 'u1', isGm: false };
const bran = { userId: 'u2', isGm: false };
const aldara = (over = {}) =>
  boardToken({
    ownerId: 'u1',
    characterId: 'c1',
    label: 'Aldara',
    hpCurrent: 7,
    hpMax: 9,
    ...over,
  });
const orc = (over = {}) =>
  boardToken({ side: 'foe', ownerId: null, label: 'Orco', monsterId: 'orc', ...over });

describe('the sheet of a character', () => {
  test('is for its owner, who reads it as their own', () => {
    expect(sheetTargetOf(aldara(), ana)).toStrictEqual({
      kind: 'character',
      characterId: 'c1',
      label: 'Aldara',
      own: true,
    });
  });

  test('is for the game master too, who reads it as the one who runs the table', () => {
    expect(sheetTargetOf(aldara(), gm)).toStrictEqual({
      kind: 'character',
      characterId: 'c1',
      label: 'Aldara',
      own: false,
    });
    expect(sheetTargetOf(aldara({ ownerId: null }), gm)).toMatchObject({ own: false });
    expect(sheetTargetOf(aldara({ ownerId: 'gm' }), gm)).toMatchObject({ own: true });
  });

  test('is not for another player, who is shown a card with what they may know', () => {
    expect(sheetTargetOf(aldara(), bran)).toStrictEqual({
      kind: 'card',
      label: 'Aldara',
      facts: ['Del grupo', '7 de 9 PG'],
    });
  });
});

describe('the stat block of a creature', () => {
  test('is for the game master', () => {
    expect(sheetTargetOf(orc(), gm)).toStrictEqual({
      kind: 'monster',
      monsterId: 'orc',
      label: 'Orco',
    });
  });

  test('is never for a player, who is told how hurt it is and nothing of what it is', () => {
    expect(sheetTargetOf(orc({ monsterId: null, hpState: 'bloodied' }), ana)).toStrictEqual({
      kind: 'card',
      label: 'Orco',
      facts: ['Hostil', 'Malherido'],
    });
    expect(sheetTargetOf(orc({ hpCurrent: 3, hpMax: 20 }), ana)).toMatchObject({
      kind: 'card',
      facts: ['Hostil', 'Malherido'],
    });
  });
});

describe('the card', () => {
  test('gives the game master the numbers of a token that is no creature', () => {
    expect(sheetTargetOf(orc({ monsterId: null, hpCurrent: 3, hpMax: 20 }), gm)).toStrictEqual({
      kind: 'card',
      label: 'Orco',
      facts: ['Hostil', '3 de 20 PG'],
    });
  });

  test('has only the side for a token with no hit points', () => {
    expect(sheetTargetOf(orc({ monsterId: null }), gm)).toStrictEqual({
      kind: 'card',
      label: 'Orco',
      facts: ['Hostil'],
    });
  });
});

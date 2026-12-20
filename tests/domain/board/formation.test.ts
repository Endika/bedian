import { describe, expect, test } from 'vitest';
import {
  clampCorner,
  extentOf,
  type Formation,
  formationOf,
} from '../../../src/domain/board/formation';
import { boardToken } from '../../server/board/boardFixtures';
import { openMap } from './moveFixtures';

describe('the formation of some tokens', () => {
  test('keeps what a paste needs, counted from the left of the leftmost and the top of the topmost', () => {
    const tokens = [
      boardToken({
        id: 'a',
        side: 'party',
        ownerId: 'u1',
        x: 5,
        y: 3,
        label: 'Aldara',
        speedFeet: 25,
      }),
      boardToken({
        id: 'b',
        side: 'foe',
        ownerId: null,
        x: 3,
        y: 4,
        label: 'Orco',
        category: 'large',
        size: 2,
        hidden: true,
        noticeDc: 12,
        visibleToParty: true,
        characterId: 'ch',
        light: { brightFeet: 10 },
      }),
    ];
    expect(formationOf(tokens)).toStrictEqual([
      {
        label: 'Aldara',
        side: 'party',
        category: 'medium',
        ambientScript: null,
        monsterId: null,
        speedFeet: 25,
        hidden: false,
        noticeDc: null,
        ownerId: 'u1',
        characterId: null,
        dx: 2,
        dy: 0,
      },
      {
        label: 'Orco',
        side: 'foe',
        category: 'large',
        ambientScript: null,
        monsterId: null,
        speedFeet: 30,
        hidden: true,
        noticeDc: 12,
        ownerId: null,
        characterId: 'ch',
        dx: 0,
        dy: 1,
      },
    ]);
  });

  test('keeps the creature of a token of the bestiary', () => {
    expect(formationOf([boardToken({ monsterId: 'wolf' })])).toMatchObject([{ monsterId: 'wolf' }]);
  });

  test('keeps the script of a background character', () => {
    const guard = boardToken({ side: 'ambient', ambientScript: 'guardia-de-ronda' });
    expect(formationOf([guard])).toMatchObject([{ ambientScript: 'guardia-de-ronda' }]);
  });

  test('of one token has it at the corner', () => {
    expect(formationOf([boardToken({ x: 7, y: 9 })])).toMatchObject([{ dx: 0, dy: 0 }]);
  });
});

const formation = (...at: [number, number, 'medium' | 'large'][]): Formation =>
  at.map(([dx, dy, category]) => ({
    label: 't',
    side: 'foe',
    category,
    ambientScript: null,
    monsterId: null,
    speedFeet: 30,
    hidden: false,
    noticeDc: null,
    ownerId: null,
    characterId: null,
    dx,
    dy,
  }));

describe('the extent of a formation', () => {
  test('reaches the far side of the token that goes furthest, its size included', () => {
    expect(extentOf(formation([0, 0, 'medium'], [3, 1, 'medium']))).toStrictEqual({
      width: 4,
      height: 2,
    });
    expect(extentOf(formation([0, 0, 'large'], [1, 1, 'medium']))).toStrictEqual({
      width: 2,
      height: 2,
    });
    expect(extentOf(formation([0, 0, 'medium'], [1, 3, 'large']))).toStrictEqual({
      width: 3,
      height: 5,
    });
  });
});

const pair = () => formation([0, 0, 'medium'], [2, 1, 'medium']);

describe('the corner of a formation on a map', () => {
  test('stays where it is while the whole formation lies on the map', () => {
    expect(clampCorner({ x: 5, y: 6 }, pair(), openMap(8, 8))).toStrictEqual({ x: 5, y: 6 });
  });

  test('is pulled back from the right and the bottom edges, so that the last token is on the map', () => {
    expect(clampCorner({ x: 7, y: 7 }, pair(), openMap(8, 8))).toStrictEqual({ x: 5, y: 6 });
  });

  test('is pulled in from the left and the top edges', () => {
    expect(clampCorner({ x: -4, y: -2 }, pair(), openMap(8, 8))).toStrictEqual({ x: 0, y: 0 });
  });

  test('is the corner of the map when the formation is wider than the map', () => {
    expect(clampCorner({ x: 3, y: 1 }, pair(), openMap(2, 1))).toStrictEqual({ x: 0, y: 0 });
  });
});

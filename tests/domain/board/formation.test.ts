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
});

import { describe, expect, test } from 'vitest';
import {
  allegianceOf,
  isShownToPlayers,
  mayBeVoiced,
  toMapToken,
} from '../../../src/domain/board/BoardToken';
import { boardToken } from '../../server/board/boardFixtures';

describe('isShownToPlayers', () => {
  test.each([
    ['party', false, false, true],
    ['party', true, false, true],
    ['party', false, true, true],
    ['ambient', false, false, true],
    ['ambient', false, true, false],
    ['ambient', true, true, false],
    ['foe', false, false, false],
    ['foe', true, false, true],
    ['foe', true, true, false],
    ['foe', false, true, false],
    ['neutral', false, false, false],
    ['neutral', true, false, true],
    ['neutral', true, true, false],
  ] as const)('%s, seen %s, hidden %s: %s', (side, visibleToParty, hidden, shown) => {
    expect(isShownToPlayers(boardToken({ side, visibleToParty, hidden }))).toBe(shown);
  });
});

describe('mayBeVoiced', () => {
  test.each([
    ['party', true, false, false],
    ['foe', true, false, true],
    ['foe', false, false, false],
    ['foe', true, true, false],
    ['neutral', true, false, true],
    ['ambient', false, false, false],
    ['ambient', true, false, true],
  ] as const)('%s, seen %s, hidden %s: %s', (side, visibleToParty, hidden, voiced) => {
    expect(mayBeVoiced(boardToken({ side, visibleToParty, hidden }))).toBe(voiced);
  });
});

describe('allegianceOf', () => {
  test('only a foe is a foe', () => {
    expect(allegianceOf('foe')).toBe('foe');
    expect(allegianceOf('party')).toBe('party');
    expect(allegianceOf('neutral')).toBe('party');
    expect(allegianceOf('ambient')).toBe('party');
  });
});

describe('toMapToken', () => {
  test('carries what the movement rules read', () => {
    expect(
      toMapToken(
        boardToken({
          id: 'a',
          side: 'foe',
          x: 3,
          y: 4,
          size: 2,
          category: 'large',
          label: 'Ogro',
          hidden: true,
          ownerId: null,
        }),
      ),
    ).toEqual({
      id: 'a',
      x: 3,
      y: 4,
      size: 2,
      category: 'large',
      label: 'Ogro',
      kind: 'monster',
      side: 'foe',
      hidden: true,
      monsterId: null,
      ownerId: null,
    });
  });

  test.each([
    ['party', 'player'],
    ['foe', 'monster'],
    ['neutral', 'npc'],
    ['ambient', 'npc'],
  ] as const)('a %s token is a %s', (side, kind) => {
    expect(toMapToken(boardToken({ side })).kind).toBe(kind);
  });
});

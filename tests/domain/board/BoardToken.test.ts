import { describe, expect, test } from 'vitest';
import {
  allegianceOf,
  isMonsterId,
  isShownToPlayers,
  mayBeVoiced,
  shownToPlayers,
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
    ['party', true, false, null, false],
    ['foe', true, false, null, true],
    ['foe', false, false, null, false],
    ['foe', true, true, null, false],
    ['neutral', true, false, null, true],
    ['ambient', false, false, null, false],
    ['ambient', true, false, null, true],
    ['foe', true, false, ['common'], true],
    ['foe', true, false, ['common', 'goblin'], true],
    ['foe', true, false, [], false],
    ['neutral', true, false, [], false],
    ['party', true, false, ['common'], false],
    ['foe', false, false, ['common'], false],
    ['foe', true, true, ['common'], false],
  ] as const)(
    '%s, seen %s, hidden %s, languages %j: %s',
    (side, visibleToParty, hidden, languageIds, voiced) => {
      expect(mayBeVoiced(boardToken({ side, visibleToParty, hidden }), languageIds)).toBe(voiced);
    },
  );
});

describe('shownToPlayers', () => {
  test('never tells what creature a token is: a disguise would give it away', () => {
    expect(shownToPlayers(boardToken({ monsterId: 'giant-spider' })).monsterId).toBeNull();
  });
});

describe('isMonsterId', () => {
  test.each([
    ['giant-spider', true],
    ['goblin', true],
    ['t-rex-2', true],
    ['a'.repeat(60), true],
    ['a'.repeat(61), false],
    ['', false],
    ['Giant-Spider', false],
    ['giant spider', false],
    ['giant_spider', false],
    ['-spider', false],
    ['spider-', false],
    ['giant--spider', false],
    ['giant-spider\n', false],
    [null, false],
    [7, false],
  ] as const)('%j: %s', (value, ok) => {
    expect(isMonsterId(value)).toBe(ok);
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

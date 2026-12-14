import { describe, expect, test } from 'vitest';
import {
  activeViewer,
  viewpointInitial,
  viewpointOptions,
} from '../../../../src/application/board/table/viewpoints';
import type { Seat } from '../../../../src/application/campaign/CampaignSeats';

const seat = (over: Partial<Seat> = {}): Seat => ({
  id: 's1',
  controller: 'player',
  position: 1,
  userId: 'u1',
  displayName: 'Ana',
  characterId: 'c1',
  characterName: 'Aldara',
  isMe: false,
  ...over,
});

describe('where the game master may look from', () => {
  test('is the whole board and the party, with no seats', () => {
    expect(viewpointOptions([])).toStrictEqual([
      { value: 'gm', label: 'Máster' },
      { value: 'party', label: 'El grupo' },
    ]);
  });

  test('adds each person with a character, by their id, named by the character and the person', () => {
    expect(
      viewpointOptions([
        seat(),
        seat({ id: 's2', userId: 'u2', displayName: null, characterName: 'Bran' }),
      ]),
    ).toStrictEqual([
      { value: 'gm', label: 'Máster' },
      { value: 'party', label: 'El grupo' },
      { value: 'u1', label: 'Aldara (Ana)' },
      { value: 'u2', label: 'Bran' },
    ]);
  });

  test('leaves out free and AI seats and people without a character', () => {
    expect(
      viewpointOptions([
        seat({ userId: null, displayName: null }),
        seat({ characterName: null, characterId: null }),
      ]),
    ).toHaveLength(2);
  });
});

describe('the letter that says where the table is looked from', () => {
  const options = viewpointOptions([
    seat(),
    seat({ id: 's2', userId: 'u2', displayName: null, characterName: 'bran' }),
  ]);

  test.each([
    ['gm', 'M'],
    ['party', 'G'],
    ['u1', 'A'],
    ['u2', 'B'],
    ['gone', ''],
  ])('for %s is %j', (viewer, initial) => {
    expect(viewpointInitial(options, viewer)).toBe(initial);
  });
});

describe('who the table asks as', () => {
  test('the game master, as they chose, while the person is at the table', () => {
    expect(activeViewer('gm', 'u1', [seat()])).toBe('u1');
    expect(activeViewer('gm', 'gm', [])).toBe('gm');
    expect(activeViewer('gm', 'party', [])).toBe('party');
  });

  test('the game master, as the master when the person they chose has left', () => {
    expect(activeViewer('gm', 'u1', [])).toBe('gm');
    expect(activeViewer('gm', 'u1', [seat({ characterName: null })])).toBe('gm');
  });

  test('anyone else, as the party', () => {
    expect(activeViewer('player', 'gm', [])).toBe('party');
    expect(activeViewer(null, 'gm', [])).toBe('party');
  });
});

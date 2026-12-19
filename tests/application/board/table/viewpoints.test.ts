import { describe, expect, test } from 'vitest';
import {
  activeViewer,
  openingViewer,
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
  characters: [{ id: 'c1', name: 'Aldara', principal: true }],
  isMe: false,
  ...over,
});

const principal = (name: string) => [{ id: name, name, principal: true }];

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
        seat({ id: 's2', userId: 'u2', displayName: null, characters: principal('Bran') }),
      ]),
    ).toStrictEqual([
      { value: 'gm', label: 'Máster' },
      { value: 'party', label: 'El grupo' },
      { value: 'u1', label: 'Aldara (Ana)' },
      { value: 'u2', label: 'Bran' },
    ]);
  });

  test('names a person after the principal and leaves out one whose characters are all spares', () => {
    const spare = [{ id: 'm', name: 'Mula', principal: false }];
    const both = [...spare, ...principal('Bran')];
    expect(viewpointOptions([seat({ characters: both })])[2]).toStrictEqual({
      value: 'u1',
      label: 'Bran (Ana)',
    });
    expect(viewpointOptions([seat({ characters: spare })])).toHaveLength(2);
  });

  test('includes the game master themselves once they sit with a character, and looks from there', () => {
    const mine = seat({ userId: 'gm1', displayName: 'Ana', isMe: true });
    expect(viewpointOptions([mine]).at(-1)).toStrictEqual({
      value: 'gm1',
      label: 'Aldara (Ana)',
    });
    expect(activeViewer('gm', 'gm1', [mine])).toBe('gm1');
    expect(activeViewer('gm', 'gm1', [])).toBe('gm');
  });

  test('leaves out free and AI seats and people without a character', () => {
    expect(
      viewpointOptions([seat({ userId: null, displayName: null }), seat({ characters: [] })]),
    ).toHaveLength(2);
  });
});

describe('the letter that says where the table is looked from', () => {
  const options = viewpointOptions([
    seat(),
    seat({ id: 's2', userId: 'u2', displayName: null, characters: principal('bran') }),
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
    expect(activeViewer('gm', 'u1', [seat({ characters: [] })])).toBe('gm');
  });

  test('anyone else, as the party', () => {
    expect(activeViewer('player', 'gm', [])).toBe('party');
    expect(activeViewer(null, 'gm', [])).toBe('party');
  });
});

describe('where the table opens', () => {
  const mine = seat({ isMe: true });
  const read = (seats: Seat[]) => ({ seats, answered: true });

  test('is not known until the role is', () => {
    expect(openingViewer(null, 'ia', read([mine]))).toBeNull();
  });

  test('is the party for a player, whatever else the table is', () => {
    expect(openingViewer('player', 'humano', read([]))).toBe('party');
    expect(openingViewer('player', 'ia', { seats: [], answered: false })).toBe('party');
  });

  test('is the master’s place for whoever runs the game, with or without a seat of their own', () => {
    expect(openingViewer('gm', 'humano', read([mine]))).toBe('gm');
    expect(openingViewer('gm', 'copiloto', read([mine]))).toBe('gm');
    expect(openingViewer('gm', null, read([mine]))).toBe('gm');
    expect(openingViewer('gm', 'humano', { seats: [], answered: false })).toBe('gm');
  });

  test('is the party in a game with an AI game master and a seat of their own', () => {
    expect(openingViewer('gm', 'ia', read([seat(), mine]))).toBe('party');
  });

  test('is the master’s place with an AI game master and no seat of their own', () => {
    expect(openingViewer('gm', 'ia', read([seat()]))).toBe('gm');
    expect(openingViewer('gm', 'ia', read([]))).toBe('gm');
  });

  test('waits for the seats when it depends on them', () => {
    expect(openingViewer('gm', 'ia', { seats: [], answered: false })).toBeNull();
  });
});

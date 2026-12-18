import { describe, expect, test } from 'vitest';
import type { Seat } from '../../../../src/application/campaign/CampaignSeats';
import {
  checkConcepts,
  companionSeats,
  partyLevel,
  readCompanionCount,
  roomForCompanions,
} from '../../../../src/application/campaign/companionTable/companionForm';
import type { CharacterSummary } from '../../../../src/application/character/CharacterRepository';

type SeatSpec = Partial<Omit<Seat, 'characters'>> & { characterId?: string | null };

const seat = ({ characterId = null, ...rest }: SeatSpec = {}): Seat => ({
  id: 's',
  controller: 'player',
  position: 1,
  userId: null,
  displayName: null,
  characters: characterId === null ? [] : [{ id: characterId, name: characterId, principal: true }],
  isMe: false,
  ...rest,
});

const summary = (id: string, ...levels: number[]): CharacterSummary => ({
  id,
  name: id,
  profileId: 'srd-5.2',
  classes: levels.map((level, index) => ({ classId: `c${index}`, level })),
  speciesId: 'human',
  backgroundId: 'soldier',
  grammaticalGender: 'neutral',
  updatedAt: '2026-01-01T00:00:00Z',
  portraitAssetId: null,
});

describe('companionSeats and roomForCompanions', () => {
  test('count only the AI seats that have a character', () => {
    const seats = [
      seat({ controller: 'ai', characterId: 'a' }),
      seat({ controller: 'ai' }),
      seat({ controller: 'player', characterId: 'b' }),
    ];
    expect(companionSeats(seats)).toStrictEqual([seats[0]]);
    expect(roomForCompanions(seats)).toBe(2);
  });

  test('a full table has no room left', () => {
    const seats = ['a', 'b', 'c', 'd'].map((id) => seat({ controller: 'ai', characterId: id }));
    expect(roomForCompanions(seats)).toBe(0);
  });
});

describe('partyLevel', () => {
  test('is level 1 when no character can be read', () => {
    expect(partyLevel([seat({ characterId: 'x' }), seat()], [])).toBe(1);
  });

  test('skips the seats with no character', () => {
    expect(partyLevel([seat(), seat({ characterId: 'a' })], [summary('a', 4)])).toBe(4);
  });

  test('is the rounded average of the characters at the table that can be read', () => {
    const seats = [
      seat({ characterId: 'a' }),
      seat({ characterId: 'b' }),
      seat({ characterId: 'unread' }),
    ];
    expect(partyLevel(seats, [summary('a', 3), summary('b', 2, 1), summary('z', 20)])).toBe(3);
    expect(partyLevel(seats.slice(0, 2), [summary('a', 3), summary('b', 4)])).toBe(4);
    expect(partyLevel(seats.slice(0, 2), [summary('a', 3), summary('b', 2)])).toBe(3);
  });

  test('never goes under 1 nor over 20', () => {
    expect(partyLevel([seat({ characterId: 'a' })], [summary('a', 0)])).toBe(1);
    expect(partyLevel([seat({ characterId: 'a' })], [summary('a', 15, 15)])).toBe(20);
  });
});

describe('checkConcepts', () => {
  test('trims the concepts and gives them back', () => {
    expect(checkConcepts(['  una clériga  ', 'un pícaro'])).toStrictEqual({
      ok: true,
      value: ['una clériga', 'un pícaro'],
    });
  });

  test('names the first concept that is blank', () => {
    expect(checkConcepts(['bien', '   ', ''])).toStrictEqual({
      ok: false,
      issue: { index: 1, message: 'Cuéntale al máster cómo es el compañero 2.' },
    });
  });

  test('refuses a concept over 300 characters but takes one of exactly 300', () => {
    expect(checkConcepts(['a'.repeat(300)]).ok).toBe(true);
    expect(checkConcepts(['a'.repeat(301)])).toStrictEqual({
      ok: false,
      issue: {
        index: 0,
        message: 'La idea del compañero 1 se pasa de 300 caracteres: acórtala.',
      },
    });
  });

  test('counts characters, not UTF-16 units', () => {
    expect(checkConcepts(['😀'.repeat(300)]).ok).toBe(true);
  });

  test('refuses characters that cannot be kept', () => {
    expect(checkConcepts(['hola\u0000'])).toStrictEqual({
      ok: false,
      issue: {
        index: 0,
        message: 'La idea del compañero 1 lleva caracteres que no se admiten.',
      },
    });
  });
});

describe('readCompanionCount', () => {
  test.each([
    ['2', 3, 2],
    [' 3 ', 3, 3],
    ['5', 2, 2],
    ['0', 3, 0],
    ['', 3, 0],
    ['-1', 3, 0],
    ['1.5', 3, 0],
    ['abc', 3, 0],
    ['12', 20, 12],
    ['123', 200, 123],
    ['1234', 2000, 0],
  ])('reads %j with room for %i as %i', (text, room, expected) => {
    expect(readCompanionCount(text, room)).toBe(expected);
  });
});

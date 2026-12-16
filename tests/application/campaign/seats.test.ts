import { describe, expect, test } from 'vitest';
import {
  type Castable,
  SEAT_LIMIT,
  type Seat,
} from '../../../src/application/campaign/CampaignSeats';
import {
  AI_SEAT_LABEL,
  castableIn,
  FREE_SEAT_LABEL,
  isCastable,
  isFreePersonSeat,
  isFull,
  isTakenPersonSeat,
  occupantLabel,
  pickableIn,
  picksOwnCharacter,
  principalOf,
  seatName,
  sitsAtTable,
} from '../../../src/application/campaign/seats';

const seat = (overrides: Partial<Seat> = {}): Seat => ({
  id: 's',
  controller: 'player',
  position: 1,
  userId: null,
  displayName: null,
  characters: [],
  isMe: false,
  ...overrides,
});

const sat = { userId: 'u', displayName: 'Ben' };

describe('occupantLabel', () => {
  test('says who sits, or that the seat is free, or that the AI plays it', () => {
    expect(occupantLabel(seat())).toBe('Plaza libre');
    expect(FREE_SEAT_LABEL).toBe('Plaza libre');
    expect(occupantLabel(seat({ controller: 'ai' }))).toBe('Compañero IA');
    expect(AI_SEAT_LABEL).toBe('Compañero IA');
    expect(occupantLabel(seat(sat))).toBe('Ben');
    expect(occupantLabel(seat({ ...sat, isMe: true }))).toBe('Ben (tú)');
  });

  test('an AI seat is the AI whatever else it says', () => {
    expect(occupantLabel(seat({ controller: 'ai', ...sat }))).toBe('Compañero IA');
  });

  test('a person without a name is somebody', () => {
    expect(occupantLabel(seat({ userId: 'u' }))).toBe('Alguien');
    expect(occupantLabel(seat({ userId: 'u', isMe: true }))).toBe('Alguien (tú)');
  });
});

const cast = (...names: string[]) =>
  names.map((name, index) => ({ id: name.toLowerCase(), name, principal: index === 1 }));

describe('principalOf', () => {
  test('is the character marked principal, wherever it is listed', () => {
    expect(principalOf(seat({ characters: cast('Aldara', 'Boro', 'Cira') }))).toStrictEqual({
      id: 'boro',
      name: 'Boro',
      principal: true,
    });
  });

  test('is none for a seat with nobody cast', () => {
    expect(principalOf(seat())).toBeNull();
    expect(
      principalOf(seat({ characters: [{ id: 'a', name: 'A', principal: false }] })),
    ).toBeNull();
  });
});

describe('what a seat is', () => {
  test('free and taken person seats', () => {
    expect(isFreePersonSeat(seat())).toBe(true);
    expect(isFreePersonSeat(seat(sat))).toBe(false);
    expect(isFreePersonSeat(seat({ controller: 'ai' }))).toBe(false);
    expect(isTakenPersonSeat(seat(sat))).toBe(true);
    expect(isTakenPersonSeat(seat())).toBe(false);
    expect(isTakenPersonSeat(seat({ controller: 'ai', userId: 'u' }))).toBe(false);
  });

  test('a table is full at eight seats', () => {
    expect(SEAT_LIMIT).toBe(8);
    expect(isFull(Array(7).fill(seat()))).toBe(false);
    expect(isFull(Array(8).fill(seat()))).toBe(true);
    expect(isFull(Array(9).fill(seat()))).toBe(true);
  });

  test('a seat is named by its position', () => {
    expect(seatName({ position: 3 })).toBe('Plaza 3');
  });
});

describe('sitsAtTable', () => {
  test("is whether any seat is the asker's", () => {
    expect(sitsAtTable([])).toBe(false);
    expect(sitsAtTable([seat(), seat({ isMe: false })])).toBe(false);
    expect(sitsAtTable([seat(), seat({ isMe: true })])).toBe(true);
  });
});

describe('isCastable', () => {
  test('is every seat but a free person seat', () => {
    expect(isCastable(seat())).toBe(false);
    expect(isCastable(seat(sat))).toBe(true);
    expect(isCastable(seat({ controller: 'ai' }))).toBe(true);
  });
});

describe('castableIn', () => {
  const one = (seatId: string, characterId: string): Castable => ({
    seatId,
    characterId,
    name: characterId,
  });
  const all = [one('s', 'a'), one('s', 'b'), one('other', 'c'), one('s', 'd')];

  test('keeps the candidates of that seat only', () => {
    expect(castableIn(seat(), [], all).map(({ characterId }) => characterId)).toStrictEqual([
      'a',
      'b',
      'd',
    ]);
  });

  test('leaves out whoever already plays in any seat of the table', () => {
    const seats = [
      seat({ characters: [{ id: 'a', name: 'A', principal: true }] }),
      seat({ id: 'x', characters: [{ id: 'd', name: 'D', principal: true }] }),
    ];
    expect(castableIn(seat(), seats, all).map(({ characterId }) => characterId)).toStrictEqual([
      'b',
    ]);
  });
});

describe('picksOwnCharacter', () => {
  const mine = seat({ ...sat, isMe: true });
  test('is for the person in a person seat, with or without a character, never the gm', () => {
    expect(picksOwnCharacter(mine, false)).toBe(true);
    expect(
      picksOwnCharacter(
        seat({ ...sat, isMe: true, characters: [{ id: 'c', name: 'A', principal: true }] }),
        false,
      ),
    ).toBe(true);
    expect(picksOwnCharacter(mine, true)).toBe(false);
    expect(picksOwnCharacter(seat({ ...sat }), false)).toBe(false);
    expect(picksOwnCharacter(seat({ isMe: true, controller: 'ai' }), false)).toBe(false);
  });
});

describe('pickableIn', () => {
  const cast = (id: string) => [{ id, name: id, principal: true }];
  test('leaves out the sheets another seat plays, and keeps the ones this seat does', () => {
    const sheets = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const here = seat({ id: 'here', characters: cast('a') });
    const seats = [here, seat({ id: 'there', characters: cast('b') }), seat({ id: 'none' })];
    expect(pickableIn(sheets, here, seats)).toStrictEqual([{ id: 'a' }, { id: 'c' }]);
    expect(pickableIn(sheets, here, [])).toStrictEqual(sheets);
  });
});

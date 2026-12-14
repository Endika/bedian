import { describe, expect, test } from 'vitest';
import { SEAT_LIMIT, type Seat } from '../../../src/application/campaign/CampaignSeats';
import {
  AI_SEAT_LABEL,
  characterChoices,
  characterLabel,
  FREE_SEAT_LABEL,
  isFreePersonSeat,
  isFull,
  isTakenPersonSeat,
  NO_CHARACTER_LABEL,
  occupantLabel,
  seatName,
} from '../../../src/application/campaign/seats';
import type { CharacterSummary } from '../../../src/application/character/CharacterRepository';

const seat = (overrides: Partial<Seat> = {}): Seat => ({
  id: 's',
  controller: 'player',
  position: 1,
  userId: null,
  displayName: null,
  characterId: null,
  characterName: null,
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

describe('characterLabel', () => {
  test('a free seat says nothing, any other says the character or that there is none', () => {
    expect(characterLabel(seat())).toBeNull();
    expect(characterLabel(seat(sat))).toBe('Sin ficha');
    expect(NO_CHARACTER_LABEL).toBe('Sin ficha');
    expect(characterLabel(seat({ ...sat, characterName: 'Aldara' }))).toBe('Aldara');
    expect(characterLabel(seat({ controller: 'ai' }))).toBe('Sin ficha');
    expect(characterLabel(seat({ controller: 'ai', characterName: 'Robo' }))).toBe('Robo');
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

describe('characterChoices', () => {
  const summary = (id: string, name: string, profileId: string): CharacterSummary => ({
    id,
    name,
    profileId,
    classes: [],
    speciesId: 'human',
    backgroundId: 'soldier',
    grammaticalGender: 'feminine',
    updatedAt: 'x',
  });
  const owned = [summary('a', 'Aldara', 'srd-5.2'), summary('b', 'Boro', 'other')];

  test('lists the characters of the ruleset of the campaign, with their names', () => {
    expect(characterChoices(seat(), owned, 'srd-5.2')).toStrictEqual([{ id: 'a', name: 'Aldara' }]);
    expect(characterChoices(seat(), owned, 'none')).toStrictEqual([]);
  });

  test('keeps the one already chosen when it is among them', () => {
    expect(characterChoices(seat({ characterId: 'a' }), owned, 'srd-5.2')).toStrictEqual([
      { id: 'a', name: 'Aldara' },
    ]);
  });

  test('keeps the one already chosen once, wherever it is among several', () => {
    const several = [...owned, summary('c', 'Cira', 'srd-5.2')];
    expect(characterChoices(seat({ characterId: 'c' }), several, 'srd-5.2')).toStrictEqual([
      { id: 'a', name: 'Aldara' },
      { id: 'c', name: 'Cira' },
    ]);
  });

  test('puts the one chosen first when it is not among them', () => {
    expect(
      characterChoices(seat({ characterId: 'z', characterName: 'Zeta' }), owned, 'srd-5.2'),
    ).toStrictEqual([
      { id: 'z', name: 'Zeta' },
      { id: 'a', name: 'Aldara' },
    ]);
    expect(characterChoices(seat({ characterId: 'z' }), owned, 'srd-5.2')[0]).toStrictEqual({
      id: 'z',
      name: 'Sin ficha',
    });
  });
});

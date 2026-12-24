import { describe, expect, test } from 'vitest';
import {
  ambientPiece,
  CREATURE_SIDES,
  clampCell,
  creaturePiece,
  dropOn,
  type NewPiece,
  pendingCast,
  personPiece,
  placeRequest,
} from '../../../../src/application/board/table/pieces';
import type { Seat } from '../../../../src/application/campaign/CampaignSeats';
import type { AmbientScript } from '../../../../src/domain/ambient/AmbientScript';
import { openMap } from '../../../domain/board/moveFixtures';
import { boardToken } from '../../../server/board/boardFixtures';

const piece = (over: Partial<NewPiece> = {}): NewPiece => ({
  label: 'Orco',
  side: 'foe',
  category: 'medium',
  ownerId: null,
  characterId: null,
  ...over,
});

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

describe('a creature of the bestiary', () => {
  const wolf = { id: 'wolf', name: 'Lobo', sizes: ['large'] };

  test('is a piece of its size, called after it, on the side it is put', () => {
    expect(creaturePiece(wolf, ' ', 'foe')).toStrictEqual({
      label: 'Lobo',
      side: 'foe',
      category: 'large',
      ownerId: null,
      characterId: null,
      monsterId: 'wolf',
    });
    expect(CREATURE_SIDES.map(({ side, label }) => [side, label])).toStrictEqual([
      ['foe', 'Hostil'],
      ['neutral', 'Neutral'],
      ['party', 'Aliado del grupo'],
    ]);
  });

  test('takes the name typed, no longer than a token allows, cut by letters', () => {
    const called = (name: string) => creaturePiece(wolf, name, 'party').label;
    expect(called('  Colmillo ')).toBe('Colmillo');
    expect(called('a'.repeat(41))).toBe('a'.repeat(40));
    expect(called(`${'a'.repeat(39)}😀😀`)).toBe(`${'a'.repeat(39)}😀`);
  });
});

describe('a person', () => {
  const face = { id: 'gente-tabernera', name: 'Tabernera' };

  test('is a neutral piece with the face picked, called as typed or after the face', () => {
    expect(personPiece(face, 'Odila')).toStrictEqual({
      label: 'Odila',
      side: 'neutral',
      category: 'medium',
      ownerId: null,
      characterId: null,
      portrait: 'gente-tabernera',
    });
    expect(personPiece(face, '').label).toBe('Tabernera');
  });

  test('is placed with its face', () => {
    const { token } = placeRequest('b1', 4, personPiece(face, ''), { x: 0, y: 0 });
    expect(token).toMatchObject({ label: 'Tabernera', portrait: 'gente-tabernera' });
  });
});

describe('the cast waiting for a token', () => {
  const pair = [
    { id: 'c1', name: 'Aldara', principal: true },
    { id: 'c2', name: 'Mula', principal: false },
  ];

  test('lists, by person, every character cast in their seat, as a piece of the party carried by them', () => {
    expect(pendingCast([seat({ characters: pair })], [])).toStrictEqual([
      {
        seatId: 's1',
        person: 'Ana',
        pieces: [
          {
            piece: {
              label: 'Aldara',
              side: 'party',
              category: 'medium',
              ownerId: 'u1',
              characterId: 'c1',
            },
            principal: true,
          },
          {
            piece: {
              label: 'Mula',
              side: 'party',
              category: 'medium',
              ownerId: 'u1',
              characterId: 'c2',
            },
            principal: false,
          },
        ],
      },
    ]);
  });

  test('leaves out the characters that already have a token, whoever carries it', () => {
    const tokens = [boardToken({ characterId: 'c1', ownerId: 'u9', side: 'neutral' })];
    const [pending] = pendingCast([seat({ characters: pair })], tokens);
    expect(pending?.pieces.map(({ piece }) => piece.characterId)).toStrictEqual(['c2']);
  });

  test('leaves out a seat with every character on the board and one with none cast', () => {
    expect(pendingCast([seat()], [boardToken({ characterId: 'c1' })])).toStrictEqual([]);
    expect(pendingCast([seat({ characters: [] })], [])).toStrictEqual([]);
  });

  test('lists a seat of the AI too, with nobody to carry its tokens', () => {
    const ai = seat({ controller: 'ai', userId: null, displayName: null });
    expect(pendingCast([ai], [])[0]).toMatchObject({
      person: 'Compañero IA',
      pieces: [{ piece: { ownerId: null, characterId: 'c1' } }],
    });
  });
});

describe('where a piece lands', () => {
  const map = () => openMap(8, 6);

  test('is the cell itself when the piece fits there', () => {
    expect(clampCell({ x: 3, y: 2 }, piece(), map())).toStrictEqual({ x: 3, y: 2 });
  });

  test('a drop on the map lands, and one off it of any side does not', () => {
    expect(dropOn({ x: 7, y: 5 }, piece({ category: 'large' }), map())).toStrictEqual({
      x: 6,
      y: 4,
    });
    expect(dropOn({ x: 0, y: 0 }, piece(), map())).toStrictEqual({ x: 0, y: 0 });
    expect(dropOn({ x: -1, y: 0 }, piece(), map())).toBeNull();
    expect(dropOn({ x: 0, y: -1 }, piece(), map())).toBeNull();
    expect(dropOn({ x: 8, y: 0 }, piece(), map())).toBeNull();
    expect(dropOn({ x: 0, y: 6 }, piece(), map())).toBeNull();
  });
});

describe('the request to place a piece', () => {
  test('asks for the cell, the speed of a creature and a piece in sight', () => {
    expect(placeRequest('b1', 4, piece(), { x: 2, y: 3 })).toStrictEqual({
      boardId: 'b1',
      version: 4,
      token: {
        label: 'Orco',
        side: 'foe',
        category: 'medium',
        x: 2,
        y: 3,
        speedFeet: 30,
        hidden: false,
      },
    });
  });

  test('asks for a character and a cell only, whatever else the piece says, so the sheet decides the rest', () => {
    const cast = piece({ side: 'party', ownerId: 'u1', characterId: 'c1', category: 'large' });
    expect(placeRequest('b1', 4, cast, { x: 2, y: 3 })).toStrictEqual({
      boardId: 'b1',
      version: 4,
      token: { characterId: 'c1', x: 2, y: 3 },
    });
  });

  test('gives an ally of the party its owner, and none when it has none', () => {
    const owned = piece({ side: 'party', ownerId: 'u1' });
    expect(placeRequest('b1', 4, owned, { x: 0, y: 0 }).token).toMatchObject({ ownerId: 'u1' });
    const free = piece({ side: 'party' });
    expect(placeRequest('b1', 4, free, { x: 0, y: 0 }).token).toMatchObject({ ownerId: null });
  });
});

describe('a background character as a piece', () => {
  const script = (over: Partial<AmbientScript> = {}): AmbientScript => ({
    id: 'guardia-de-ronda',
    name: 'Guardia de ronda',
    description: 'Recorre las calles.',
    category: 'ciudad',
    size: 'large',
    behaviour: { kind: 'patrol' },
    lines: ['Uno', 'Dos', 'Tres'],
    reaction: 'watch',
    ...over,
  });

  test('takes the name, the size and the script of the library, on the ambient side and moved by nobody', () => {
    expect(ambientPiece(script())).toStrictEqual({
      label: 'Guardia de ronda',
      side: 'ambient',
      category: 'large',
      ownerId: null,
      characterId: null,
      ambientScript: 'guardia-de-ronda',
    });
  });

  test('has its name cut to the longest a token has', () => {
    expect(ambientPiece(script({ name: 'ñ'.repeat(41) })).label).toBe('ñ'.repeat(40));
    expect(ambientPiece(script({ name: 'ñ'.repeat(40) })).label).toBe('ñ'.repeat(40));
  });

  test('is asked for with its script, and a piece with none asks for no script at all', () => {
    const asked = placeRequest('b1', 4, ambientPiece(script()), { x: 1, y: 2 }).token;
    expect(asked).toMatchObject({ side: 'ambient', ambientScript: 'guardia-de-ronda' });
    expect('ambientScript' in placeRequest('b1', 4, piece(), { x: 1, y: 2 }).token).toBe(false);
  });

  test('is asked for with its creature, and a generic piece asks for none at all', () => {
    const asked = placeRequest('b1', 4, piece({ monsterId: 'giant-spider' }), { x: 1, y: 2 }).token;
    expect(asked).toMatchObject({ monsterId: 'giant-spider' });
    expect('monsterId' in placeRequest('b1', 4, piece(), { x: 1, y: 2 }).token).toBe(false);
  });
});

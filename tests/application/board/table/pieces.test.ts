import { describe, expect, test } from 'vitest';
import {
  ALLY,
  ambientPiece,
  clampCell,
  dropOn,
  type NewPiece,
  newPiece,
  PIECE_KINDS,
  type PieceKind,
  pendingSeats,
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

describe('the kinds of piece', () => {
  test('are of the party, hostile, neutral and scenery, named as the sides are', () => {
    expect(PIECE_KINDS.map(({ id, label, side }) => [id, label, side])).toStrictEqual([
      ['ally', 'Del grupo', 'party'],
      ['foe', 'Hostil', 'foe'],
      ['neutral', 'Neutral', 'neutral'],
      ['scenery', 'Escenario', 'ambient'],
    ]);
    expect(PIECE_KINDS[0]).toBe(ALLY);
  });

  test('each has the name a piece of it bears until it is named', () => {
    expect(PIECE_KINDS.map(({ name }) => name)).toStrictEqual([
      'Ficha del grupo',
      'Ficha hostil',
      'Ficha neutral',
      'Ficha de escenario',
    ]);
  });
});

describe('a new piece', () => {
  test('is named as typed, of the side of its kind and with no owner', () => {
    expect(newPiece(ALLY, '  Remedios ', 'large')).toStrictEqual({
      label: 'Remedios',
      side: 'party',
      category: 'large',
      ownerId: null,
    });
    const foe = PIECE_KINDS.find((kind) => kind.id === 'foe') as PieceKind;
    expect(newPiece(foe, 'Orco', 'medium').side).toBe('foe');
  });

  test('is named after its kind when no name is typed', () => {
    expect(newPiece(ALLY, '   ', 'medium').label).toBe('Ficha del grupo');
    expect(newPiece(ALLY, '', 'medium').label).toBe('Ficha del grupo');
  });

  test('has a name no longer than a token allows, cut by letters', () => {
    expect(newPiece(ALLY, 'a'.repeat(40), 'medium').label).toBe('a'.repeat(40));
    expect(newPiece(ALLY, 'a'.repeat(41), 'medium').label).toBe('a'.repeat(40));
    expect(newPiece(ALLY, `${'a'.repeat(39)}😀😀`, 'medium').label).toBe(`${'a'.repeat(39)}😀`);
  });
});

describe('the seats waiting for a token', () => {
  test('are those with a person and a character and no token of the party of theirs', () => {
    expect(pendingSeats([seat()], [])).toStrictEqual([
      {
        seatId: 's1',
        piece: { label: 'Aldara', side: 'party', category: 'medium', ownerId: 'u1' },
      },
    ]);
  });

  test('leave out those whose person already moves a token of the party', () => {
    expect(pendingSeats([seat()], [boardToken({ ownerId: 'u1' })])).toStrictEqual([]);
  });

  test('count a token of another side or another person as no token of theirs', () => {
    const tokens = [boardToken({ side: 'neutral', ownerId: 'u1' }), boardToken({ ownerId: 'u2' })];
    expect(pendingSeats([seat()], tokens)).toHaveLength(1);
  });

  test('name the token after the principal, not a spare', () => {
    const characters = [
      { id: 'c0', name: 'Mula', principal: false },
      { id: 'c1', name: 'Aldara', principal: true },
    ];
    expect(pendingSeats([seat({ characters })], [])[0]?.piece.label).toBe('Aldara');
    expect(pendingSeats([seat({ characters: [characters[0]!] })], [])).toStrictEqual([]);
  });

  test('leave out free seats and seats with no character', () => {
    expect(pendingSeats([seat({ userId: null })], [])).toStrictEqual([]);
    expect(pendingSeats([seat({ characters: [] })], [])).toStrictEqual([]);
  });
});

describe('where a piece lands', () => {
  const map = () => openMap(8, 6);

  test('is the cell itself when the piece fits there', () => {
    expect(clampCell({ x: 3, y: 2 }, piece(), map())).toStrictEqual({ x: 3, y: 2 });
  });

  test('is pulled in so that a big piece is whole on the map', () => {
    expect(clampCell({ x: 7, y: 5 }, piece({ category: 'large' }), map())).toStrictEqual({
      x: 6,
      y: 4,
    });
    expect(clampCell({ x: 7, y: 5 }, piece({ category: 'huge' }), map())).toStrictEqual({
      x: 5,
      y: 3,
    });
  });

  test('is kept from the top left too', () => {
    expect(clampCell({ x: -2, y: -1 }, piece(), map())).toStrictEqual({ x: 0, y: 0 });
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

  test('gives an ally of the party its owner, and none when it has none', () => {
    const owned = piece({ side: 'party', ownerId: 'u1' });
    expect(placeRequest('b1', 4, owned, { x: 0, y: 0 }).token.ownerId).toBe('u1');
    const free = piece({ side: 'party' });
    expect(placeRequest('b1', 4, free, { x: 0, y: 0 }).token.ownerId).toBeNull();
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
});

import { describe, expect, it } from 'vitest';
import { castOffer, mapToolsShown } from '../../../../src/application/board/table/boardToolbar';
import type { PendingCast } from '../../../../src/application/board/table/pieces';

const cast = (names: string[]): PendingCast => ({
  seatId: 's',
  person: 'Ana',
  pieces: names.map((label) => ({
    piece: { label, side: 'party', category: 'medium', ownerId: 'u', characterId: label },
    principal: false,
  })),
});

describe('castOffer', () => {
  it('offers nothing when the whole party is on the board', () => {
    expect(castOffer([])).toBeNull();
  });

  it('counts the characters still to place across the seats', () => {
    expect(castOffer([cast(['Kira']), cast(['Bo', 'Zed'])])).toBe('Colocar personajes (3)');
  });
});

describe('mapToolsShown', () => {
  it('stays shut until asked', () => {
    expect(mapToolsShown(false, [false, false])).toBe(false);
  });

  it('opens when asked', () => {
    expect(mapToolsShown(true, [false])).toBe(true);
  });

  it('stays open while any tool is in use', () => {
    expect(mapToolsShown(false, [false, true])).toBe(true);
  });
});

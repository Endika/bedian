import type { AmbientScript } from '../../../domain/ambient/AmbientScript';
import type { BoardToken } from '../../../domain/board/BoardToken';
import { DEFAULT_SPEED_FEET } from '../../../domain/board/BoardToken';
import type { Cell } from '../../../domain/board/edges';
import {
  FOOTPRINT_OF,
  type GridMap,
  MAX_LABEL_LENGTH,
  type SizeCategory,
  type TokenSide,
} from '../../../domain/board/GridMap';
import { categoryOfMonster } from '../../../domain/board/monsterCategory';
import type { Seat } from '../../campaign/CampaignSeats';
import { occupantLabel } from '../../campaign/seats';
import type { PlaceTokenRequest } from '../BoardGateway';
import { SIDE_LABELS } from '../editor/entities';

/**
 * A piece the game master may put on the board: what it is called, whose side it is on, how big, and
 * who moves it. One made from a character cast at the table has the character's id, and the server
 * reads the rest from the sheet.
 */
export type NewPiece = {
  label: string;
  side: TokenSide;
  category: SizeCategory;
  ownerId: string | null;
  /** The slug of the ambient script of a background character. */
  ambientScript?: string;
  /** The slug of the bestiary creature the piece is made from. */
  monsterId?: string;
  /** The stock portrait of a person it is given. */
  portrait?: string;
  characterId: string | null;
};

/** The sides a creature of the bestiary may be put on, the usual one first. */
export const CREATURE_SIDES = [
  { side: 'foe', label: SIDE_LABELS.foe },
  { side: 'neutral', label: SIDE_LABELS.neutral },
  { side: 'party', label: 'Aliado del grupo' },
] as const satisfies readonly { side: TokenSide; label: string }[];

export type CreatureSide = (typeof CREATURE_SIDES)[number]['side'];

/** The name as typed, or `otherwise` when nothing was, cut to the longest name a token has. */
const nameOr = (typed: string, otherwise: string): string =>
  [...(typed.trim() || otherwise)].slice(0, MAX_LABEL_LENGTH).join('');

/** A creature of the bestiary as a piece: it has its size and is called after it unless the game master names it. */
export const creaturePiece = (
  monster: { id: string; name: string; sizes: readonly string[] },
  name: string,
  side: CreatureSide,
): NewPiece => ({
  label: nameOr(name, monster.name),
  side,
  category: categoryOfMonster(monster),
  ownerId: null,
  characterId: null,
  monsterId: monster.id,
});

/** Somebody with the face of a stock portrait as a piece, called after what it shows unless the game master names them. */
export const personPiece = (portrait: { id: string; name: string }, name: string): NewPiece => ({
  label: nameOr(name, portrait.name),
  side: 'neutral',
  category: 'medium',
  ownerId: null,
  characterId: null,
  portrait: portrait.id,
});

/** A background character of the library as a piece: it has the name and the size of its script and belongs to the ambient side. */
export const ambientPiece = (script: AmbientScript): NewPiece => ({
  label: [...script.name].slice(0, MAX_LABEL_LENGTH).join(''),
  side: 'ambient',
  category: script.size,
  ownerId: null,
  characterId: null,
  ambientScript: script.id,
});

/** The characters cast in the seat of one person that have no token on the board yet, the principal first. */
export type PendingCast = {
  seatId: string;
  person: string;
  pieces: { piece: NewPiece; principal: boolean }[];
};

/**
 * The cast the game master may still put on the board, by person: every character cast in a seat that
 * no token of the board stands for, the principal first, as the seat lists them. The token bears the
 * name of the character; the server gives it the size, speed and senses of the sheet and the person
 * of the seat to move it. A seat with everything on the board is not listed.
 */
export function pendingCast(seats: readonly Seat[], tokens: readonly BoardToken[]): PendingCast[] {
  const placed = new Set(tokens.map(({ characterId }) => characterId));
  return seats.flatMap((seat) => {
    const pieces = seat.characters
      .filter(({ id }) => !placed.has(id))
      .map(({ id, name, principal }) => ({
        piece: {
          label: name,
          side: 'party' as const,
          category: 'medium' as const,
          ownerId: seat.userId,
          characterId: id,
        },
        principal,
      }));
    return pieces.length === 0 ? [] : [{ seatId: seat.id, person: occupantLabel(seat), pieces }];
  });
}

/** The top left cell nearest to `cell` where a piece lies wholly on the map. */
export function clampCell(cell: Cell, piece: Pick<NewPiece, 'category'>, map: GridMap): Cell {
  const size = FOOTPRINT_OF[piece.category];
  return {
    x: Math.max(0, Math.min(cell.x, map.width - size)),
    y: Math.max(0, Math.min(cell.y, map.height - size)),
  };
}

/** Where a piece dropped on `cell` lands, or null when `cell` is off the map: a piece is never dropped past its edge. */
export function dropOn(cell: Cell, piece: Pick<NewPiece, 'category'>, map: GridMap): Cell | null {
  const inside = cell.x >= 0 && cell.y >= 0 && cell.x < map.width && cell.y < map.height;
  return inside ? clampCell(cell, piece, map) : null;
}

/** What to ask the server to put `piece` at `at` on a board that is at `version`. */
export function placeRequest(
  boardId: string,
  version: number,
  piece: NewPiece,
  at: Cell,
): PlaceTokenRequest {
  if (piece.characterId !== null) {
    return { boardId, version, token: { characterId: piece.characterId, x: at.x, y: at.y } };
  }
  return {
    boardId,
    version,
    token: {
      label: piece.label,
      side: piece.side,
      category: piece.category,
      x: at.x,
      y: at.y,
      speedFeet: DEFAULT_SPEED_FEET,
      hidden: false,
      ...(piece.side === 'party' ? { ownerId: piece.ownerId } : {}),
      ...(piece.ambientScript === undefined ? {} : { ambientScript: piece.ambientScript }),
      ...(piece.monsterId === undefined ? {} : { monsterId: piece.monsterId }),
      ...(piece.portrait === undefined ? {} : { portrait: piece.portrait }),
    },
  };
}

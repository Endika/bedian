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
  characterId: string | null;
};

export type PieceKind = {
  id: string;
  label: string;
  side: TokenSide;
  /** What a piece of the kind is called until it is named. */
  name: string;
};

/** The kinds of piece made on the spot; a character is placed from its seat. */
export const ALLY: PieceKind = {
  id: 'ally',
  label: SIDE_LABELS.party,
  side: 'party',
  name: 'Ficha del grupo',
};

export const FOE: PieceKind = {
  id: 'foe',
  label: SIDE_LABELS.foe,
  side: 'foe',
  name: 'Ficha hostil',
};

export const PIECE_KINDS: readonly PieceKind[] = [
  ALLY,
  FOE,
  { id: 'neutral', label: SIDE_LABELS.neutral, side: 'neutral', name: 'Ficha neutral' },
  { id: 'scenery', label: SIDE_LABELS.ambient, side: 'ambient', name: 'Ficha de escenario' },
];

/** A piece of a kind, named as the game master typed it or else as its kind, and cut to the longest name a token has. */
export function newPiece(
  kind: PieceKind,
  name: string,
  category: SizeCategory,
  monsterId: string | null,
): NewPiece {
  const typed = name.trim();
  return {
    label: [...(typed === '' ? kind.name : typed)].slice(0, MAX_LABEL_LENGTH).join(''),
    side: kind.side,
    category,
    ownerId: null,
    characterId: null,
    ...(monsterId === null ? {} : { monsterId }),
  };
}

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
    },
  };
}

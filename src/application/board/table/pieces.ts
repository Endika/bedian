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
import { principalOf } from '../../campaign/seats';
import type { PlaceTokenRequest } from '../BoardGateway';
import { SIDE_LABELS } from '../editor/entities';

/** A piece the game master may put on the board: what it is called, whose side it is on, how big, and who moves it. */
export type NewPiece = {
  label: string;
  side: TokenSide;
  category: SizeCategory;
  ownerId: string | null;
  /** The slug of the ambient script of a background character. */
  ambientScript?: string;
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

export const PIECE_KINDS: readonly PieceKind[] = [
  ALLY,
  { id: 'foe', label: SIDE_LABELS.foe, side: 'foe', name: 'Ficha hostil' },
  { id: 'neutral', label: SIDE_LABELS.neutral, side: 'neutral', name: 'Ficha neutral' },
  { id: 'scenery', label: SIDE_LABELS.ambient, side: 'ambient', name: 'Ficha de escenario' },
];

/** A piece of a kind, named as the game master typed it or else as its kind, and cut to the longest name a token has. */
export function newPiece(kind: PieceKind, name: string, category: SizeCategory): NewPiece {
  const typed = name.trim();
  return {
    label: [...(typed === '' ? kind.name : typed)].slice(0, MAX_LABEL_LENGTH).join(''),
    side: kind.side,
    category,
    ownerId: null,
  };
}

/** A background character of the library as a piece: it has the name and the size of its script and belongs to the ambient side. */
export const ambientPiece = (script: AmbientScript): NewPiece => ({
  label: [...script.name].slice(0, MAX_LABEL_LENGTH).join(''),
  side: 'ambient',
  category: script.size,
  ownerId: null,
  ambientScript: script.id,
});

/** A seat with its character that has no token of the party on the board yet. */
export type PendingSeat = { seatId: string; piece: NewPiece };

/**
 * The seats whose character has no token on the board: a person with a character, and no token of the
 * party that they move. The token is theirs and bears the name of the character. A token cannot be
 * made from the character itself yet, as the server takes no character id when placing.
 */
export function pendingSeats(seats: readonly Seat[], tokens: readonly BoardToken[]): PendingSeat[] {
  return seats.flatMap((seat) => {
    const principal = principalOf(seat);
    return seat.userId !== null &&
      principal !== null &&
      !tokens.some((token) => token.side === 'party' && token.ownerId === seat.userId)
      ? [
          {
            seatId: seat.id,
            piece: {
              label: principal.name,
              side: 'party' as const,
              category: 'medium' as const,
              ownerId: seat.userId,
            },
          },
        ]
      : [];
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
    },
  };
}

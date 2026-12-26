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

/** With `characterId` the server reads the rest from the sheet. */
export type NewPiece = {
  label: string;
  side: TokenSide;
  category: SizeCategory;
  ownerId: string | null;
  ambientScript?: string;
  monsterId?: string;
  portrait?: string;
  characterId: string | null;
};

export const CREATURE_SIDES = [
  { side: 'foe', label: SIDE_LABELS.foe },
  { side: 'neutral', label: SIDE_LABELS.neutral },
  { side: 'party', label: 'Aliado del grupo' },
] as const satisfies readonly { side: TokenSide; label: string }[];

export type CreatureSide = (typeof CREATURE_SIDES)[number]['side'];

const nameOr = (typed: string, otherwise: string): string =>
  [...(typed.trim() || otherwise)].slice(0, MAX_LABEL_LENGTH).join('');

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

export const personPiece = (portrait: { id: string; name: string }, name: string): NewPiece => ({
  label: nameOr(name, portrait.name),
  side: 'neutral',
  category: 'medium',
  ownerId: null,
  characterId: null,
  portrait: portrait.id,
});

export const ambientPiece = (script: AmbientScript): NewPiece => ({
  label: [...script.name].slice(0, MAX_LABEL_LENGTH).join(''),
  side: 'ambient',
  category: script.size,
  ownerId: null,
  characterId: null,
  ambientScript: script.id,
});

export type PendingCast = {
  seatId: string;
  person: string;
  pieces: { piece: NewPiece; principal: boolean }[];
};

/**
 * Principal first. The server takes size, speed, senses and mover from the sheet and seat. Seats
 * with everyone on the board are not listed.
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

export function clampCell(cell: Cell, piece: Pick<NewPiece, 'category'>, map: GridMap): Cell {
  const size = FOOTPRINT_OF[piece.category];
  return {
    x: Math.max(0, Math.min(cell.x, map.width - size)),
    y: Math.max(0, Math.min(cell.y, map.height - size)),
  };
}

export function dropOn(cell: Cell, piece: Pick<NewPiece, 'category'>, map: GridMap): Cell | null {
  const inside = cell.x >= 0 && cell.y >= 0 && cell.x < map.width && cell.y < map.height;
  return inside ? clampCell(cell, piece, map) : null;
}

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

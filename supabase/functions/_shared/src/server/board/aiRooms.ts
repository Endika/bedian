// Generated from src/server/board/aiRooms.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NamedRoom } from '../../domain/board/rooms.ts';
import { roomsOf } from '../../domain/board/rooms.ts';
import type { BoardStore } from './ports.ts';

/** The rooms of a board, or none when the board is not there. */
export type RoomsReader = (boardId: string) => Promise<readonly NamedRoom[]>;

/** The rooms as the game master of the AI is told them: out of the whole map only the areas leave here, with their name and their cells. */
export function createRoomsReader(store: Pick<BoardStore, 'load'>): RoomsReader {
  return async (boardId) => {
    const board = await store.load(boardId);
    return board ? roomsOf(board.map) : [];
  };
}

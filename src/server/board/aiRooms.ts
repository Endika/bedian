import type { NamedRoom } from '../../domain/board/rooms';
import { roomsOf } from '../../domain/board/rooms';
import type { BoardStore } from './ports';

/** The rooms of a board, or none when the board is not there. */
export type RoomsReader = (boardId: string) => Promise<readonly NamedRoom[]>;

/** The rooms as the game master of the AI is told them: out of the whole map only the areas leave here, with their name and their cells. */
export function createRoomsReader(store: Pick<BoardStore, 'load'>): RoomsReader {
  return async (boardId) => {
    const board = await store.load(boardId);
    return board ? roomsOf(board.map) : [];
  };
}

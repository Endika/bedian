import type { NamedRoom } from '../../domain/board/rooms';
import { roomsOf } from '../../domain/board/rooms';
import type { BoardReader } from './ports';

export type RoomsReader = (boardId: string) => Promise<readonly NamedRoom[]>;

/** Only the areas' names and cells leave the map. */
export function createRoomsReader(store: BoardReader): RoomsReader {
  return async (boardId) => {
    const board = await store.load(boardId);
    return board ? roomsOf(board.map) : [];
  };
}

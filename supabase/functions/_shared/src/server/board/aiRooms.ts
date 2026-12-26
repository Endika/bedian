// Generated from src/server/board/aiRooms.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NamedRoom } from '../../domain/board/rooms.ts';
import { roomsOf } from '../../domain/board/rooms.ts';
import type { BoardReader } from './ports.ts';

export type RoomsReader = (boardId: string) => Promise<readonly NamedRoom[]>;

/** Only the areas' names and cells leave the map. */
export function createRoomsReader(store: BoardReader): RoomsReader {
  return async (boardId) => {
    const board = await store.load(boardId);
    return board ? roomsOf(board.map) : [];
  };
}

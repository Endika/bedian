import type { GridMap } from '../../src/domain/board/GridMap';
import type {
  BoardCreator,
  CreateFailure,
  MapLibrary,
  NewBoard,
} from '../../src/server/board/ports';

export type MadeBoard = NewBoard & { id: string; createdAt: string };

export type FakeBoardCreator = BoardCreator & {
  made: MadeBoard[];
  /** The next create fails in this way. */
  failNext(error: CreateFailure): void;
};

/** The boards a campaign may have, as the database allows. */
const BOARD_LIMIT = 20;

export function createFakeBoardCreator(campaigns: readonly string[]): FakeBoardCreator {
  let failure: CreateFailure | null = null;
  const creator: FakeBoardCreator = {
    made: [],
    failNext: (error) => {
      failure = error;
    },
    async create(board) {
      const error = failure;
      failure = null;
      if (error) return { ok: false, error };
      if (!campaigns.includes(board.campaignId)) return { ok: false, error: 'not_found' };
      if (creator.made.filter((b) => b.campaignId === board.campaignId).length >= BOARD_LIMIT) {
        return { ok: false, error: 'limit' };
      }
      const id = `b1000000-0000-4000-8000-${String(creator.made.length + 1).padStart(12, '0')}`;
      creator.made.push({
        ...structuredClone(board),
        id,
        createdAt: `2026-12-1${creator.made.length}T10:00:00.000Z`,
      });
      return { ok: true, boardId: id, version: 1 };
    },
  };
  return creator;
}

export type FakeMapLibrary = MapLibrary & {
  /** Puts a map in the library of a person. */
  add(ownerId: string, mapId: string, map: GridMap): void;
};

export function createFakeMapLibrary(): FakeMapLibrary {
  const maps = new Map<string, GridMap>();
  return {
    add: (ownerId, mapId, map) => maps.set(`${ownerId}/${mapId}`, structuredClone(map)),
    load: async (ownerId, mapId) => structuredClone(maps.get(`${ownerId}/${mapId}`) ?? null),
  };
}

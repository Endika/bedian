import type { GridMap } from '../../src/domain/board/GridMap';
import type {
  ActivateResult,
  BoardActivator,
  BoardCreator,
  BoardSources,
  CreateFailure,
  LibraryMap,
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
      const same = [...creator.made]
        .reverse()
        .find((b) => b.campaignId === board.campaignId && b.sourceMapId === board.sourceMapId);
      if (same) return { ok: true, boardId: same.id, version: 1, reused: true };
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

/** The boards of the creator that were made from a map: the newest is the last made. */
export function createFakeBoardSources(creator: FakeBoardCreator): BoardSources {
  return {
    newestFrom: async (campaignId, mapId) =>
      [...creator.made]
        .reverse()
        .find((b) => b.campaignId === campaignId && b.sourceMapId === mapId)?.id ?? null,
  };
}

export type FakeMapLibrary = MapLibrary & {
  /** Puts a map in the library of a person, with the name they gave it. */
  add(ownerId: string, mapId: string, map: GridMap, name?: string): void;
};

export function createFakeMapLibrary(): FakeMapLibrary {
  const maps = new Map<string, LibraryMap>();
  return {
    add: (ownerId, mapId, map, name = 'Mapa') =>
      maps.set(`${ownerId}/${mapId}`, structuredClone({ name, map })),
    load: async (ownerId, mapId) => structuredClone(maps.get(`${ownerId}/${mapId}`) ?? null),
  };
}

export type FakeActivator = BoardActivator & {
  /** The boards the campaign was told to play on, in order. */
  activations: string[];
  /** The next activation fails in this way. */
  failNext(error: Extract<ActivateResult, { ok: false }>['error']): void;
};

/** Activates any board, as the boards made by a creator are not in the store of the fake table. */
export function createFakeActivator(): FakeActivator {
  let failure: Extract<ActivateResult, { ok: false }>['error'] | null = null;
  const activator: FakeActivator = {
    activations: [],
    failNext: (error) => {
      failure = error;
    },
    async activate(boardId) {
      const error = failure;
      failure = null;
      if (error) return { ok: false, error };
      activator.activations.push(boardId);
      return { ok: true };
    },
  };
  return activator;
}

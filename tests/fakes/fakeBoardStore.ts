import type { Cell } from '../../src/domain/board/edges';
import type { GridMap } from '../../src/domain/board/GridMap';
import type { BoardRole } from '../../src/server/board/playerView';
import type {
  BoardStore,
  CampaignRoles,
  LoadedBoard,
  WriteFailure,
} from '../../src/server/board/ports';

export type FakeBoardStore = BoardStore &
  CampaignRoles & {
    board: LoadedBoard;
    /** What players were last shown of the map, as saved. */
    shown: GridMap | null;
    moves: { tokenId: string; to: Cell; version: number }[];
    saves: number;
    /** The next write fails as if someone else had got in first, or in any other way. */
    failNextWrite(error: WriteFailure): void;
    setRole(userId: string, role: BoardRole): void;
  };

/** An in-memory board with the semantics of the two database functions: a version check, then a bump. */
export function createFakeBoardStore(initial: LoadedBoard): FakeBoardStore {
  const roles = new Map<string, BoardRole>();
  let failure: WriteFailure | null = null;
  const takeFailure = () => {
    const taken = failure;
    failure = null;
    return taken;
  };
  const store: FakeBoardStore = {
    board: structuredClone(initial),
    shown: null,
    moves: [],
    saves: 0,
    failNextWrite: (error) => {
      failure = error;
    },
    setRole: (userId, role) => roles.set(userId, role),
    roleOf: async (campaignId, userId) =>
      campaignId === store.board.campaignId ? (roles.get(userId) ?? null) : null,
    load: async (boardId) => (boardId === store.board.id ? structuredClone(store.board) : null),
    async moveToken(boardId, tokenId, to, version) {
      const error = takeFailure();
      if (error) return { ok: false, error };
      const token = store.board.tokens.find((candidate) => candidate.id === tokenId);
      if (boardId !== store.board.id || !token) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      store.moves.push({ tokenId, to, version });
      token.x = to.x;
      token.y = to.y;
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
    async saveMap(boardId, whole, shown, version) {
      const error = takeFailure();
      if (error) return { ok: false, error };
      if (boardId !== store.board.id) return { ok: false, error: 'not_found' };
      if (version !== store.board.version) return { ok: false, error: 'stale' };
      store.board.map = structuredClone(whole);
      store.shown = structuredClone(shown);
      store.saves += 1;
      store.board.version += 1;
      return { ok: true, version: store.board.version };
    },
  };
  return store;
}

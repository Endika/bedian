import type { SearchStore, SearchWrite } from '../../src/server/board/ports';
import type { FakeBoardStore } from './fakeBoardStore';
import type { FakeCombats } from './fakeCombats';

export type FakeSearchStore = SearchStore & {
  /** What every call asked to write, in order, whether it was written or not. */
  writes: SearchWrite[];
};

/** A search as the database writes it: the line and the spending as a combat or a table without one write them, then the marks, the door and the version. */
export function createFakeSearchStore(
  boards: FakeBoardStore,
  combats: FakeCombats,
): FakeSearchStore {
  const writes: SearchWrite[] = [];
  return {
    writes,
    async write(search) {
      writes.push(search);
      const { turn, events, requestKey, boardVersion, boardId, campaignId } = search;
      const applied = turn
        ? await combats.apply({
            combatId: turn.combatId,
            round: turn.round,
            position: turn.position,
            requestKey,
            boardId,
            boardVersion,
            tokens: [],
            sheets: [],
            spent: turn.spent,
            events,
          })
        : await combats.applyOutside({
            campaignId,
            boardId,
            boardVersion,
            requestKey,
            tokens: [],
            sheets: [],
            events,
          });
      if (!applied.applied) return { ok: false, reason: applied.reason };
      for (const mark of search.marks) {
        const kept = boards.marks.find(
          (other) => other.tokenId === search.tokenId && other.zoneId === mark.zoneId,
        );
        if (!kept) {
          boards.marks.push({ ...mark, tokenId: search.tokenId, found: mark.score >= mark.dc });
        } else if (mark.score > kept.score || String(mark.cells) !== String(kept.cells)) {
          Object.assign(kept, mark, { found: mark.score >= mark.dc });
        }
      }
      if (search.doors) {
        boards.board.map = structuredClone(search.doors.whole);
        boards.shown = structuredClone(search.doors.shown);
        boards.board.version += 1;
      } else if (search.found) {
        boards.board.version += 1;
      }
      return { ok: true, version: boards.board.version };
    },
  };
}

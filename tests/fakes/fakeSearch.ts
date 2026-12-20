import type { LoadedBoard } from '../../src/server/board/ports';
import type { SearchReply } from '../../src/server/board/searchHandler';

const MISSED: SearchReply = { ok: true, version: 1, total: 12, natural: 10, found: false };

/** The search of an AI seat: it answers what it is given and notes who looked, on which board and under which key. */
export function createFakeSearch(reply: SearchReply = MISSED) {
  const calls: { boardId: string; tokenId: string; requestKey: string }[] = [];
  const search = async (board: LoadedBoard, tokenId: string, requestKey: string) => {
    calls.push({ boardId: board.id, tokenId, requestKey });
    return reply;
  };
  return Object.assign(search, { calls });
}

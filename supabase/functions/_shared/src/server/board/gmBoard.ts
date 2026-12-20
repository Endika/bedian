// Generated from src/server/board/gmBoard.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardStore, CampaignRoles, LoadedBoard } from './ports.ts';

/**
 * The board a game master works on, if the person is the game master of its campaign and the board is
 * still at `version`. Anyone else is told the board is not there, so a player learns nothing from the answer.
 */
export async function loadBoardForGm(
  store: Pick<BoardStore, 'load'>,
  roles: CampaignRoles,
  userId: string,
  boardId: string,
  version: number,
): Promise<
  { ok: true; board: LoadedBoard } | { ok: false; error: 'board_not_found' | 'stale_version' }
> {
  const board = await store.load(boardId);
  if (!board || (await roles.roleOf(board.campaignId, userId)) !== 'gm') {
    return { ok: false, error: 'board_not_found' };
  }
  return board.version === version ? { ok: true, board } : { ok: false, error: 'stale_version' };
}

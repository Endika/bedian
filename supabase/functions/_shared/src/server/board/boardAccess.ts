// Generated from src/server/board/boardAccess.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardRole } from './playerView.ts';
import type { BoardStore, CampaignRoles, LoadedBoard, SeatHolders } from './ports.ts';

type Deps = { store: Pick<BoardStore, 'load'>; roles: CampaignRoles };

/**
 * A board and the role of the person in its campaign, or null when there is none for them: they are not of the
 * campaign, or play in it and the board is not the active one.
 */
export async function boardFor(
  { store, roles }: Deps,
  userId: string,
  boardId: string,
): Promise<{ board: LoadedBoard; role: BoardRole } | null> {
  const board = await store.load(boardId);
  const role = board ? await roles.roleOf(board.campaignId, userId) : null;
  return board && role && (role === 'gm' || board.active) ? { board, role } : null;
}

/** The board, if the person is the game master of its campaign. */
export async function boardOfGm(
  { store, roles }: Deps,
  userId: string,
  boardId: string,
): Promise<LoadedBoard | null> {
  const board = await store.load(boardId);
  return board && (await roles.roleOf(board.campaignId, userId)) === 'gm' ? board : null;
}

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
  const board = await boardOfGm({ store, roles }, userId, boardId);
  if (!board) return { ok: false, error: 'board_not_found' };
  return board.version === version ? { ok: true, board } : { ok: false, error: 'stale_version' };
}

/** Whether a board can be seen as `viewer`: the game master, the party, or a person of the campaign who plays in it or holds a seat. */
export const canBeSeenAs = async (
  { roles, seats }: { roles: CampaignRoles; seats: SeatHolders },
  campaignId: string,
  viewer: string,
): Promise<boolean> =>
  viewer === 'gm' ||
  viewer === 'party' ||
  (await roles.roleOf(campaignId, viewer)) === 'player' ||
  (await seats.holdsSeat(campaignId, viewer));

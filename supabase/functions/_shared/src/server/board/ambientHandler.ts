// Generated from src/server/board/ambientHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { parseAmbientBody } from './boardBody.ts';
import { loadBoardForGm } from './gmBoard.ts';
import type { BoardStore, CampaignRoles, LoadedBoard, WriteFailure, WriteResult } from './ports.ts';

export type AmbientError =
  | 'invalid_request'
  | 'board_not_found'
  | 'stale_version'
  | 'in_combat'
  | 'unavailable';

export type AmbientReply = { ok: true; version: number } | { ok: false; error: AmbientError };

export type AmbientHandlerDeps = {
  store: Pick<BoardStore, 'load'>;
  roles: CampaignRoles;
  /** Walks the townsfolk of a loaded board; `again` walks them although the answer of the turn was walked for. */
  walk(board: LoadedBoard, again: boolean): Promise<WriteResult>;
  /** Whether the campaign is in a combat. */
  fighting(campaignId: string): Promise<boolean>;
};

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'board_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, AmbientError>;

/**
 * Sets the townsfolk of a board walking for the game master of its campaign, once for each press: the walk is
 * judged against the version the screen shows, so a second press with the same version finds the board moved
 * and walks nobody. Anyone else, a player included, is told the board is not there. In a combat nobody moves.
 * The board moves exactly one version, whether somebody walks or not, as at the step of a turn.
 */
export function createAmbientHandler({ store, roles, walk, fighting }: AmbientHandlerDeps) {
  return async (userId: string, body: unknown): Promise<AmbientReply> => {
    const request = parseAmbientBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    if (await fighting(loaded.board.campaignId)) return { ok: false, error: 'in_combat' };
    const written = await walk(loaded.board, true);
    return written.ok
      ? { ok: true, version: written.version }
      : { ok: false, error: WRITE_ERRORS[written.error] };
  };
}

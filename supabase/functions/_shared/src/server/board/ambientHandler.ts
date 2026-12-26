// Generated from src/server/board/ambientHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { loadBoardForGm } from './boardAccess.ts';
import { parseAmbientBody } from './boardBody.ts';
import type { BoardReader, CampaignRoles, LoadedBoard, WriteResult } from './ports.ts';
import { BOARD_WRITE_ERRORS } from './tokenControl.ts';

export type AmbientError =
  'invalid_request' | 'board_not_found' | 'stale_version' | 'in_combat' | 'unavailable';

export type AmbientReply = { ok: true; version: number } | { ok: false; error: AmbientError };

export type AmbientHandlerDeps = {
  store: BoardReader;
  roles: CampaignRoles;
  /** `again` walks even if the turn's answer was already walked for. */
  walk(board: LoadedBoard, again: boolean): Promise<WriteResult>;
  fighting(campaignId: string): Promise<boolean>;
};

/** Judged against the screen's version, so a double press walks once. GM only. */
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
      : { ok: false, error: BOARD_WRITE_ERRORS[written.error] };
  };
}

// Generated from src/server/board/activateHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { boardOfGm } from './boardAccess.ts';
import { parseActivateBody } from './boardBody.ts';
import type { BoardActivator, BoardReader, CampaignRoles } from './ports.ts';

export type ActivateError = 'invalid_request' | 'board_not_found' | 'unavailable';

export type ActivateReply = { ok: true; boardId: string } | { ok: false; error: ActivateError };

export type ActivateHandlerDeps = {
  store: BoardReader;
  roles: CampaignRoles;
  activator: BoardActivator;
};

/** No version is checked or moved. Anyone but the game master is told the board is not there. */
export function createActivateHandler({ store, roles, activator }: ActivateHandlerDeps) {
  return async (userId: string, body: unknown): Promise<ActivateReply> => {
    const request = parseActivateBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const board = await boardOfGm({ store, roles }, userId, request.boardId);
    if (!board) return { ok: false, error: 'board_not_found' };
    const saved = await activator.activate(board.id);
    if (saved.ok) return { ok: true, boardId: board.id };
    return { ok: false, error: saved.error === 'not_found' ? 'board_not_found' : 'unavailable' };
  };
}

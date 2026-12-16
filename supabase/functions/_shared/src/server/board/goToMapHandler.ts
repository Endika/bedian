// Generated from src/server/board/goToMapHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { parseGoToMapBody } from './boardBody.ts';
import type { BoardRequest, CreateError, CreateReply } from './createHandler.ts';
import type { BoardActivator, BoardSources, CampaignRoles } from './ports.ts';

export type GoToMapError = CreateError | 'board_not_found';

export type GoToMapReply =
  | { ok: true; boardId: string; created: boolean }
  | { ok: false; error: GoToMapError };

export type GoToMapHandlerDeps = {
  roles: CampaignRoles;
  sources: BoardSources;
  /** Makes a board from the map, for a person already known to be the game master. */
  make(userId: string, request: BoardRequest): Promise<CreateReply>;
  activator: BoardActivator;
};

/**
 * Takes the table to a map of the game master's library: the newest board of the campaign made from that
 * map, or a new one made from it and named after it when there is none, becomes the board the campaign plays
 * on. The board is never made twice for one map while one is there. Only the game master of the campaign
 * may; anyone else is told the campaign is not there.
 */
export function createGoToMapHandler({ roles, sources, make, activator }: GoToMapHandlerDeps) {
  return async (userId: string, body: unknown): Promise<GoToMapReply> => {
    const request = parseGoToMapBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if ((await roles.roleOf(request.campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'campaign_not_found' };
    }
    const existing = await sources.newestFrom(request.campaignId, request.mapId);
    let boardId = existing;
    if (boardId === null) {
      const made = await make(userId, { ...request, name: null });
      if (!made.ok) return made;
      boardId = made.boardId;
    }
    const activated = await activator.activate(boardId);
    if (!activated.ok) {
      return {
        ok: false,
        error: activated.error === 'not_found' ? 'board_not_found' : 'unavailable',
      };
    }
    return { ok: true, boardId, created: existing === null };
  };
}

import { parseGoToMapBody } from './boardBody';
import type { BoardRequest, CreateError, CreateReply } from './createHandler';
import type { BoardActivator, BoardSources, CampaignRoles } from './ports';

export type GoToMapError = CreateError | 'board_not_found';

export type GoToMapReply =
  { ok: true; boardId: string; created: boolean } | { ok: false; error: GoToMapError };

export type GoToMapHandlerDeps = {
  roles: CampaignRoles;
  sources: BoardSources;
  /** The person is already known to be the game master. */
  make(userId: string, request: BoardRequest): Promise<CreateReply>;
  activator: BoardActivator;
};

/** A map is never made into a second board. */
export function createGoToMapHandler({ roles, sources, make, activator }: GoToMapHandlerDeps) {
  return async (userId: string, body: unknown): Promise<GoToMapReply> => {
    const request = parseGoToMapBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if ((await roles.roleOf(request.campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'campaign_not_found' };
    }
    let boardId = await sources.newestFrom(request.campaignId, request.mapId);
    let created = false;
    if (boardId === null) {
      const made = await make(userId, { ...request, name: null });
      if (!made.ok) return made;
      boardId = made.boardId;
      created = !made.reused;
    }
    const activated = await activator.activate(boardId);
    if (!activated.ok) {
      return {
        ok: false,
        error: activated.error === 'not_found' ? 'board_not_found' : 'unavailable',
      };
    }
    return { ok: true, boardId, created };
  };
}

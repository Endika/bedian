import type { Cell } from '../../domain/board/edges';
import { openGroundOf } from '../../domain/board/openGround';
import { boardOfGm } from './boardAccess';
import { parseRouteBody } from './boardBody';
import type { BoardReader, CampaignRoles, WalkStore } from './ports';

export type RouteError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'out_of_bounds'
  | 'cell_blocked'
  | 'unavailable';

/** Empty for a token with no route. */
export type RouteReply = { ok: true; route: Cell[] } | { ok: false; error: RouteError };

export type RouteHandlerDeps = {
  store: BoardReader;
  roles: CampaignRoles;
  walks: Pick<WalkStore, 'memories' | 'setRoute'>;
  /** Only tokens with a patrol script have a route. */
  patrolling: ReadonlySet<string | null>;
};

/** Routes never reach players. A cut stretch is allowed, as a door may open later. */
export function createRouteHandler({ store, roles, walks, patrolling }: RouteHandlerDeps) {
  return async (userId: string, body: unknown): Promise<RouteReply> => {
    const request = parseRouteBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const board = await boardOfGm({ store, roles }, userId, request.boardId);
    if (!board) return { ok: false, error: 'board_not_found' };
    const token = board.tokens.find(({ id }) => id === request.tokenId);
    if (!token) return { ok: false, error: 'token_not_found' };
    if (!patrolling.has(token.ambientScript)) return { ok: false, error: 'invalid_request' };
    if (request.route === undefined) {
      const memory = (await walks.memories(board.id)).find(({ tokenId }) => tokenId === token.id);
      return { ok: true, route: [...(memory?.route ?? [])] };
    }

    const route = request.route ?? [];
    const standable = openGroundOf(board.map);
    for (const { x, y } of route) {
      if (x < 0 || y < 0 || x + token.size > board.map.width || y + token.size > board.map.height) {
        return { ok: false, error: 'out_of_bounds' };
      }
      if (!standable(token.size, x, y)) return { ok: false, error: 'cell_blocked' };
    }
    const saved = await walks.setRoute(board.id, token.id, route.length === 0 ? null : route);
    if (!saved.ok) {
      return { ok: false, error: saved.error === 'not_found' ? 'token_not_found' : 'unavailable' };
    }
    return { ok: true, route };
  };
}

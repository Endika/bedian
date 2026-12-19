// Generated from src/server/board/routeHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../../domain/board/edges.ts';
import { openGroundOf } from '../../domain/board/openGround.ts';
import { parseRouteBody } from './boardBody.ts';
import type { BoardStore, CampaignRoles, WalkStore } from './ports.ts';

export type RouteError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'out_of_bounds'
  | 'cell_blocked'
  | 'unavailable';

/** The route of a token, which is none (an empty list) for a token that has not one. */
export type RouteReply = { ok: true; route: Cell[] } | { ok: false; error: RouteError };

export type RouteHandlerDeps = {
  store: Pick<BoardStore, 'load'>;
  roles: CampaignRoles;
  walks: Pick<WalkStore, 'memories' | 'setRoute'>;
  /** The slugs of the scripts that patrol: only a token with one of them has a route. */
  patrolling: ReadonlySet<string>;
};

/**
 * Reads, or sets, the route a patrol walks, for the game master of the campaign only: a player, or anyone who is
 * not at the table, is told the board is not there, and a route is never part of any answer a player gets. Only a
 * token whose script patrols has a route. A route is from one to `MAX_ROUTE_POINTS` cells, each on the map and
 * where a creature of the size of the token can stand; a stretch between two of them that is cut is not refused,
 * since a door may be opened later. With no `route` in the request it is read; with `null` or an empty list the
 * route is taken away. It changes nothing a player is shown, so the board keeps its version.
 */
export function createRouteHandler({ store, roles, walks, patrolling }: RouteHandlerDeps) {
  return async (userId: string, body: unknown): Promise<RouteReply> => {
    const request = parseRouteBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const board = await store.load(request.boardId);
    if (!board || (await roles.roleOf(board.campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'board_not_found' };
    }
    const token = board.tokens.find(({ id }) => id === request.tokenId);
    if (!token) return { ok: false, error: 'token_not_found' };
    if (token.ambientScript === null || !patrolling.has(token.ambientScript)) {
      return { ok: false, error: 'invalid_request' };
    }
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

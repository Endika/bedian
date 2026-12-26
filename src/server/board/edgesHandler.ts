import { applyEdgeChanges } from '../../domain/board/edgeChanges';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy';
import type { ByProfile } from '../ByProfile';
import { loadBoardForGm } from './boardAccess';
import { parseEdgesBody } from './boardBody';
import { projectMapForPlayers } from './playerView';
import type { BoardReader, CampaignRoles, MapWriter } from './ports';
import { observe } from './sight';
import { BOARD_WRITE_ERRORS } from './tokenControl';

export type EdgesError =
  'invalid_request' | 'board_not_found' | 'out_of_bounds' | 'stale_version' | 'unavailable';

/** Edges that were not already as asked. */
export type EdgesReply =
  { ok: true; version: number; changed: number } | { ok: false; error: EdgesError };

export type EdgesHandlerDeps = {
  store: BoardReader & MapWriter;
  roles: CampaignRoles;
  visionFor: ByProfile<VisionPolicy>;
};

/** All or nothing. A secret door stays a wall to players. */
export function createEdgesHandler({ store, roles, visionFor }: EdgesHandlerDeps) {
  return async (userId: string, body: unknown): Promise<EdgesReply> => {
    const request = parseEdgesBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board } = loaded;
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };

    const applied = applyEdgeChanges(board.map, request.changes);
    if (!applied) return { ok: false, error: 'out_of_bounds' };
    if (applied.changed === 0) return { ok: true, version: board.version, changed: 0 };

    const { sight } = observe(applied.map, board.tokens, vision);
    const saved = await store.saveMap(
      board.id,
      applied.map,
      projectMapForPlayers(applied.map),
      board.version,
      sight,
    );
    return saved.ok
      ? { ok: true, version: saved.version, changed: applied.changed }
      : { ok: false, error: BOARD_WRITE_ERRORS[saved.error] };
  };
}

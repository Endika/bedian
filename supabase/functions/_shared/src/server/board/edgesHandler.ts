// Generated from src/server/board/edgesHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { applyEdgeChanges } from '../../domain/board/edgeChanges.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { parseEdgesBody } from './boardBody.ts';
import { loadBoardForGm } from './gmBoard.ts';
import { projectMapForPlayers } from './playerView.ts';
import type { BoardStore, CampaignRoles, WriteFailure } from './ports.ts';
import { observe } from './sight.ts';

export type EdgesError =
  | 'invalid_request'
  | 'board_not_found'
  | 'out_of_bounds'
  | 'stale_version'
  | 'unavailable';

/** `changed` is how many edges were not already as asked. */
export type EdgesReply =
  | { ok: true; version: number; changed: number }
  | { ok: false; error: EdgesError };

export type EdgesHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
};

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'board_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, EdgesError>;

/**
 * Changes walls, windows and doors of a board for the game master of its campaign, judged against the
 * version the screen saw: a batch of edges, each to become nothing, a wall, a window, a door or a secret
 * door. Everything is stored or nothing is, and an edge off the map refuses the batch. The map is saved
 * with what players are shown of it (a secret door is still a wall to them) and with what the party sees
 * through the edges as they now are, as when a door is worked. A batch that changes nothing is
 * answered with the version it found. Anyone else, or a board that is not there, is told the board is
 * not there.
 */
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
      : { ok: false, error: WRITE_ERRORS[saved.error] };
  };
}

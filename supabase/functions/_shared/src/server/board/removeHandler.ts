// Generated from src/server/board/removeHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { parseRemoveBody } from './boardBody.ts';
import { loadBoardForGm } from './gmBoard.ts';
import type { BoardStore, CampaignRoles, WriteFailure } from './ports.ts';
import { observe } from './sight.ts';

export type RemoveError =
  | 'invalid_request'
  | 'board_not_found'
  | 'token_not_found'
  | 'stale_version'
  | 'unavailable';

export type RemoveReply =
  | { ok: true; version: number; tokens: BoardToken[] }
  | { ok: false; error: RemoveError };

export type RemoveHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
};

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'token_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, RemoveError>;

/**
 * Takes a token off a board for the game master of its campaign. The light the token carried goes
 * with it, and so do its illusory copies, which cannot outlast it; the party's sight is worked out
 * again without them, all saved in one step.
 */
export function createRemoveHandler({ store, roles, visionFor }: RemoveHandlerDeps) {
  return async (userId: string, body: unknown): Promise<RemoveReply> => {
    const request = parseRemoveBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const loaded = await loadBoardForGm(store, roles, userId, request.boardId, request.version);
    if (!loaded.ok) return loaded;
    const { board } = loaded;
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };

    const lights = board.map.lights.filter((light) => light.tokenId !== request.tokenId);
    const whole = { ...board.map, lights };
    const { tokens, sight } = observe(
      whole,
      board.tokens.filter(
        (token) => token.id !== request.tokenId && token.copyOf !== request.tokenId,
      ),
      vision,
    );
    const saved = await store.removeToken(
      board.id,
      request.tokenId,
      lights.length === board.map.lights.length ? null : whole,
      board.version,
      sight,
    );
    return saved.ok
      ? { ok: true, version: saved.version, tokens }
      : { ok: false, error: WRITE_ERRORS[saved.error] };
  };
}

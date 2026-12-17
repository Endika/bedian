// Generated from src/server/board/fogHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isExplored, paintFogCells } from '../../domain/board/fog/FogMemory.ts';
import type { FogBody } from './boardBody.ts';
import { parseFogBody } from './boardBody.ts';
import type { BoardStore, CampaignRoles, WriteFailure } from './ports.ts';

export type FogError =
  | 'invalid_request'
  | 'board_not_found'
  | 'forbidden'
  | 'out_of_bounds'
  | 'stale_version'
  | 'unavailable';

export type FogReply = { ok: true; version: number } | { ok: false; error: FogError };

export type FogHandlerDeps = { store: BoardStore; roles: CampaignRoles };

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'board_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, FogError>;

/** What one reading of the board and one write of its fog come to: `retry` is a board that changed in between. */
type Attempt = FogReply | 'retry';

async function paint(
  { store, roles }: FogHandlerDeps,
  userId: string,
  request: FogBody,
): Promise<Attempt> {
  const board = await store.load(request.boardId);
  const role = board ? await roles.roleOf(board.campaignId, userId) : null;
  if (!board || !role || (role === 'player' && !board.active)) {
    return { ok: false, error: 'board_not_found' };
  }
  if (role !== 'gm') return { ok: false, error: 'forbidden' };
  const { width, height, fog: hasFog } = board.map;
  if (!hasFog) return { ok: false, error: 'invalid_request' };
  const inside = request.cells.every(({ x, y }) => x >= 0 && x < width && y >= 0 && y < height);
  if (!inside) return { ok: false, error: 'out_of_bounds' };

  const before = await store.readFog(board.id, width, height);
  if (before === 'unreadable') return { ok: false, error: 'unavailable' };
  const wanted = request.mode === 'reveal';
  const indices = request.cells.map(({ x, y }) => y * width + x);
  if (indices.every((index) => isExplored(before, index) === wanted)) {
    return { ok: true, version: board.version };
  }
  const saved = await store.saveFog(
    board.id,
    paintFogCells(before, indices, wanted),
    board.version,
  );
  if (saved.ok) return { ok: true, version: saved.version };
  return saved.error === 'stale' ? 'retry' : { ok: false, error: WRITE_ERRORS[saved.error] };
}

/**
 * The game master's brush: covers cells (the party forgets them) or reveals them (the party remembers
 * them as explored) in the fog the whole party shares. A stroke is a change of cells, not of a version
 * the screen saw, so it is judged against the version this handler reads (the `version` of the body is
 * only kept for older callers) and, when the board moves between the read and the write, read and
 * written once more. The write replaces the memory under the lock of the board. A revealed cell is only
 * explored, never in sight, so it shows no foe and no trap and a secret door stays the wall that
 * players see; what a token sees now is seen again whatever was covered. A map without fog, or one
 * whose stored memory cannot be read, is refused. A player of the campaign is told `forbidden`; anyone
 * else, or a board that is not there, that the board is not there.
 */
export function createFogHandler(deps: FogHandlerDeps) {
  return async (userId: string, body: unknown): Promise<FogReply> => {
    const request = parseFogBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const first = await paint(deps, userId, request);
    if (first !== 'retry') return first;
    const second = await paint(deps, userId, request);
    return second === 'retry' ? { ok: false, error: 'stale_version' } : second;
  };
}

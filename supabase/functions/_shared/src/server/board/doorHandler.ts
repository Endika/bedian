// Generated from src/server/board/doorHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { toMapToken } from '../../domain/board/BoardToken.ts';
import {
  type DoorResult,
  edgeAt,
  touchesEdge,
  withEdgeAt,
  workDoor,
} from '../../domain/board/doors.ts';
import type { EdgeAddress } from '../../domain/board/edges.ts';
import type { DoorState } from '../../domain/board/GridMap.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import { boardFor } from './boardAccess.ts';
import { parseDoorBody } from './boardBody.ts';
import { projectMapForPlayers } from './playerView.ts';
import type { BoardReader, CampaignRoles, MapWriter } from './ports.ts';
import { observe } from './sight.ts';
import { BOARD_WRITE_ERRORS } from './tokenControl.ts';

export type DoorError =
  | 'invalid_request'
  | 'board_not_found'
  | 'forbidden'
  | 'too_far_from_door'
  | 'not_a_secret_door'
  | 'not_a_door'
  | 'door_locked'
  | 'stale_version'
  | 'unavailable';

export type DoorReply =
  | { ok: true; version: number; edge: EdgeAddress; state: DoorState }
  | { ok: false; error: DoorError };

export type DoorHandlerDeps = {
  store: BoardReader & MapWriter;
  roles: CampaignRoles;
  visionFor: ByProfile<VisionPolicy>;
};

const REFUSALS = {
  not_a_door: 'not_a_door',
  locked: 'door_locked',
  not_secret: 'not_a_secret_door',
} as const satisfies Record<Extract<DoorResult, { ok: false }>['reason'], DoorError>;

/** A secret door answers as a wall from afar, so asking tells nothing about the map. */
export function createDoorHandler({ store, roles, visionFor }: DoorHandlerDeps) {
  return async (userId: string, body: unknown): Promise<DoorReply> => {
    const request = parseDoorBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const entered = await boardFor({ store, roles }, userId, request.boardId);
    if (!entered) return { ok: false, error: 'board_not_found' };
    const { board, role } = entered;
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };

    const revealing = request.action === 'reveal' || request.action === 'reveal_open';
    if (revealing && role !== 'gm') return { ok: false, error: 'forbidden' };

    const edge = edgeAt(board.map, request.edge);
    if (!edge) return { ok: false, error: 'invalid_request' };
    const standsBeside = board.tokens.some(
      (token) =>
        token.ownerId === userId && touchesEdge(board.map, toMapToken(token), request.edge),
    );
    if (role === 'player' && !standsBeside) return { ok: false, error: 'too_far_from_door' };

    const worked = workDoor(edge, request.action);
    if (!worked.ok) return { ok: false, error: REFUSALS[worked.reason] };
    const { state } = worked.edge;
    if (!worked.changed) return { ok: true, version: board.version, edge: request.edge, state };

    const whole = withEdgeAt(board.map, request.edge, worked.edge);
    const { sight } = observe(whole, board.tokens, vision);
    const saved = await store.saveMap(
      board.id,
      whole,
      projectMapForPlayers(whole),
      board.version,
      sight,
    );
    return saved.ok
      ? { ok: true, version: saved.version, edge: request.edge, state }
      : { ok: false, error: BOARD_WRITE_ERRORS[saved.error] };
  };
}

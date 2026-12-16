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
import { parseDoorBody } from './boardBody.ts';
import { projectMapForPlayers } from './playerView.ts';
import type { BoardStore, CampaignRoles, WriteFailure } from './ports.ts';
import { observe } from './sight.ts';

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
  store: BoardStore;
  roles: CampaignRoles;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
};

const REFUSALS = {
  not_a_door: 'not_a_door',
  locked: 'door_locked',
  not_secret: 'not_a_secret_door',
} as const satisfies Record<Extract<DoorResult, { ok: false }>['reason'], DoorError>;

const WRITE_ERRORS = {
  stale: 'stale_version',
  not_found: 'board_not_found',
  unavailable: 'unavailable',
} as const satisfies Record<WriteFailure, DoorError>;

/**
 * Opens or closes a door for a signed-in person: a player needs a token of their own against it, on the
 * active board of the campaign, and
 * nobody works a door that is locked. A secret door answers as the wall that players see, and
 * only once the person stands next to it, so asking from afar tells nothing about the map. A change
 * is saved together with what the party sees through the doors as they now are. Only the game master
 * finds a secret door (`reveal`, or `reveal_open` to open it as well): it becomes a plain door that keeps
 * its state, for everyone, and a player is refused whatever the edge is.
 */
export function createDoorHandler({ store, roles, visionFor }: DoorHandlerDeps) {
  return async (userId: string, body: unknown): Promise<DoorReply> => {
    const request = parseDoorBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const board = await store.load(request.boardId);
    const role = board ? await roles.roleOf(board.campaignId, userId) : null;
    if (!board || !role || (role === 'player' && !board.active)) {
      return { ok: false, error: 'board_not_found' };
    }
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
      : { ok: false, error: WRITE_ERRORS[saved.error] };
  };
}

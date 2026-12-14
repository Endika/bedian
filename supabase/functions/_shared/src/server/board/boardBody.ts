// Generated from src/server/board/boardBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { cleanBoardName } from '../../domain/board/boardName.ts';
import type { DoorAction } from '../../domain/board/doors.ts';
import type { Cell, EdgeAddress } from '../../domain/board/edges.ts';
import { isUuid } from '../ids.ts';

/** A move longer than this is no move: 1 000 feet of speed at 5 feet a cell is 200 cells. */
export const MAX_PATH_STEPS = 200;
const MAX_COORDINATE = 10_000;
const MAX_VERSION = 2 ** 31 - 1;

export type MoveBody = { boardId: string; tokenId: string; path: Cell[]; version: number };
export type DoorBody = { boardId: string; edge: EdgeAddress; action: DoorAction };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isCoordinate = (value: unknown): value is number =>
  Number.isInteger(value) && Math.abs(value as number) <= MAX_COORDINATE;

function readCell(value: unknown): Cell | null {
  if (!isRecord(value) || !isCoordinate(value.x) || !isCoordinate(value.y)) return null;
  return { x: value.x, y: value.y };
}

function readPath(value: unknown): Cell[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_PATH_STEPS) return null;
  const path = value.map(readCell);
  return path.every((cell): cell is Cell => cell !== null) ? path : null;
}

/**
 * Reads the body of a move, or returns null. Only the known fields are read: a position, a cost or an
 * owner sent along never reaches the move, which is worked out from the path alone.
 */
export function parseMoveBody(body: unknown): MoveBody | null {
  if (!isRecord(body)) return null;
  const { boardId, tokenId, path, version } = body;
  if (!isUuid(boardId) || !isUuid(tokenId)) return null;
  if (!Number.isInteger(version) || (version as number) < 1 || (version as number) > MAX_VERSION) {
    return null;
  }
  const cells = readPath(path);
  if (!cells) return null;
  return {
    boardId: boardId.toLowerCase(),
    tokenId: tokenId.toLowerCase(),
    path: cells,
    version: version as number,
  };
}

function readEdge(value: unknown): EdgeAddress | null {
  if (!isRecord(value)) return null;
  const { axis, index } = value;
  if (axis !== 'horizontal' && axis !== 'vertical') return null;
  return Number.isInteger(index) ? { axis, index: index as number } : null;
}

/** Reads the body of a door request, or returns null. */
export function parseDoorBody(body: unknown): DoorBody | null {
  if (!isRecord(body)) return null;
  const { boardId, edge, action } = body;
  if (!isUuid(boardId) || (action !== 'open' && action !== 'close')) return null;
  const address = readEdge(edge);
  return address ? { boardId: boardId.toLowerCase(), edge: address, action } : null;
}

export type ViewBody = { boardId: string; viewer: 'party' | 'gm' | string };

/**
 * Reads the body of a view request, or returns null. `as` is `'party'`, `'gm'` for the whole board or
 * the id of a member of the campaign; an id comes back lowercase.
 */
export function parseViewBody(body: unknown): ViewBody | null {
  if (!isRecord(body)) return null;
  const { boardId, as } = body;
  if (!isUuid(boardId)) return null;
  if (as === 'party' || as === 'gm') return { boardId: boardId.toLowerCase(), viewer: as };
  return isUuid(as) ? { boardId: boardId.toLowerCase(), viewer: as.toLowerCase() } : null;
}

export type CreateBody = { campaignId: string; mapId: string; name: string };

/** Reads the body of a create request, or returns null. The name comes back trimmed and the ids lowercase. */
export function parseCreateBody(body: unknown): CreateBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, mapId, name } = body;
  if (!isUuid(campaignId) || !isUuid(mapId) || typeof name !== 'string') return null;
  const clean = cleanBoardName(name);
  return clean === null
    ? null
    : { campaignId: campaignId.toLowerCase(), mapId: mapId.toLowerCase(), name: clean };
}

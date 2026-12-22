// Generated from src/server/board/boardBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_ROUTE_POINTS } from '../../domain/ambient/patrolRoute.ts';
import {
  COVER_SIDES,
  isMonsterId,
  MAX_COPIES,
  MAX_PASTED_TOKENS,
  MAX_SPEED_FEET,
  type TokenCover,
} from '../../domain/board/BoardToken.ts';
import { cleanBoardName } from '../../domain/board/boardName.ts';
import { isCoverPortrait } from '../../domain/board/coverPortrait.ts';
import type { DoorAction } from '../../domain/board/doors.ts';
import type { EdgeChange } from '../../domain/board/edgeChanges.ts';
import type { Cell, EdgeAddress } from '../../domain/board/edges.ts';
import { MAX_FOG_CELLS } from '../../domain/board/fog/brush.ts';
import {
  type DoorState,
  type Edge,
  MAX_ID_LENGTH,
  SIZE_CATEGORIES,
  type SizeCategory,
  TOKEN_SIDES,
  type TokenSide,
} from '../../domain/board/GridMap.ts';
import { isTokenHp } from '../../domain/board/hitPoints.ts';
import { isDc } from '../../domain/board/secrets/hidingCreatures.ts';
import { isTokenBars, type TokenBars } from '../../domain/board/tokenBars.ts';
import { isConditionList, isExhaustion } from '../../domain/board/tokenConditions.ts';
import { cleanTokenLabel } from '../../domain/board/tokenLabel.ts';
import { isHexColor } from '../../domain/shared/hexColor.ts';
import { isUuid } from '../ids.ts';

/** A move longer than this is no move: 1 000 feet of speed at 5 feet a cell is 200 cells. */
export const MAX_PATH_STEPS = 200;
const MAX_COORDINATE = 10_000;
const MAX_VERSION = 2 ** 31 - 1;

export type MoveBody = {
  boardId: string;
  tokenId: string;
  path: Cell[];
  version: number;
  /** The game master puts the token on the last cell of the path, whatever lies between. */
  free: boolean;
};
export type SearchBody = { boardId: string; tokenId: string; requestKey: string };

/** Reads the body of a search: the token that looks and the key of the attempt, which asking again with repeats. */
export function parseSearchBody(body: unknown): SearchBody | null {
  if (!isRecord(body)) return null;
  const { boardId, tokenId, requestKey } = body;
  if (!isUuid(boardId) || !isUuid(tokenId) || !isUuid(requestKey)) return null;
  return {
    boardId: boardId.toLowerCase(),
    tokenId: tokenId.toLowerCase(),
    requestKey: requestKey.toLowerCase(),
  };
}

const DOOR_ACTIONS: readonly unknown[] = ['open', 'close', 'reveal', 'reveal_open'];
const isDoorAction = (value: unknown): value is DoorAction => DOOR_ACTIONS.includes(value);

export type FogMode = 'cover' | 'reveal';
export type FogBody = { boardId: string; version: number; cells: Cell[]; mode: FogMode };
export type DoorBody = { boardId: string; edge: EdgeAddress; action: DoorAction };

const isSet = (ids: readonly string[]): boolean => new Set(ids).size === ids.length;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isCoordinate = (value: unknown): value is number =>
  Number.isInteger(value) && Math.abs(value as number) <= MAX_COORDINATE;

const isVersion = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_VERSION;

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
 * owner sent along never reaches the move, which is worked out from the path alone. `free` is true only
 * when it is sent as `true`; a sender that does not know it asks for a walk.
 */
export function parseMoveBody(body: unknown): MoveBody | null {
  if (!isRecord(body)) return null;
  const { boardId, tokenId, path, version } = body;
  if (!isUuid(boardId) || !isUuid(tokenId)) return null;
  if (!isVersion(version)) return null;
  const cells = readPath(path);
  if (!cells) return null;
  return {
    boardId: boardId.toLowerCase(),
    tokenId: tokenId.toLowerCase(),
    path: cells,
    version,
    free: body.free === true,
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
  if (!isUuid(boardId) || !isDoorAction(action)) return null;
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

/** The body of a request for what a viewer knows of the secrets of a board; `viewer` is `'party'`, `'gm'` or the id of a person. */
export type SecretsBody = ViewBody;

/** Reads the body of a secrets request, or returns null. An id comes back lowercase. */
export function parseSecretsBody(body: unknown): SecretsBody | null {
  return isRecord(body) ? parseViewBody({ boardId: body.boardId, as: body.viewer }) : null;
}

export const SECRET_ACTIONS = ['rearm', 'disarm', 'found', 'finish'] as const;
export type SecretActBody = {
  boardId: string;
  zoneId: string;
  action: (typeof SECRET_ACTIONS)[number];
};

/** Reads the body of a request to act on a zone that hides something, or returns null. The id of the board comes back lowercase. */
export function parseSecretActBody(body: unknown): SecretActBody | null {
  if (!isRecord(body)) return null;
  const { boardId, zoneId, action } = body;
  const chosen = SECRET_ACTIONS.find((one) => one === action);
  if (!isUuid(boardId) || !chosen || typeof zoneId !== 'string') return null;
  return zoneId.length >= 1 && zoneId.length <= MAX_ID_LENGTH
    ? { boardId: boardId.toLowerCase(), zoneId, action: chosen }
    : null;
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

export type GoToMapBody = { campaignId: string; mapId: string };

/** Reads the body of a go-to-map request, or returns null. The ids come back lowercase. */
export function parseGoToMapBody(body: unknown): GoToMapBody | null {
  if (!isRecord(body) || !isUuid(body.campaignId) || !isUuid(body.mapId)) return null;
  return { campaignId: body.campaignId.toLowerCase(), mapId: body.mapId.toLowerCase() };
}

export type TransferBody = { boardId: string; version: number; fromBoardId: string | null };

/**
 * Reads the body of a transfer, which names the board the group goes to and the version the caller saw of
 * it, and may name the board the group is on, or returns null.
 */
export function parseTransferBody(body: unknown): TransferBody | null {
  if (!isRecord(body) || !isUuid(body.boardId) || !isVersion(body.version)) return null;
  const { fromBoardId } = body;
  if (fromBoardId !== undefined && fromBoardId !== null && !isUuid(fromBoardId)) return null;
  return {
    boardId: body.boardId.toLowerCase(),
    version: body.version,
    fromBoardId: typeof fromBoardId === 'string' ? fromBoardId.toLowerCase() : null,
  };
}

export type GatherBody = { boardId: string; version: number };

/** Reads the body of a gather, which names the board the party is brought to and the version the caller saw of it, or returns null. */
export function parseGatherBody(body: unknown): GatherBody | null {
  if (!isRecord(body) || !isUuid(body.boardId) || !isVersion(body.version)) return null;
  return { boardId: body.boardId.toLowerCase(), version: body.version };
}

export type NewToken = {
  label: string;
  side: TokenSide;
  category: SizeCategory;
  /** The slug of a script of the ambient library, only for a token of the ambient side. */
  ambientScript: string | null;
  /** The slug of the bestiary creature it is made from. */
  monsterId: string | null;
  x: number;
  y: number;
  speedFeet: number;
  hidden: boolean;
  /** How hard it is for the party to notice it while it hides, or null for one that nobody notices. */
  noticeDc: number | null;
  ownerId: string | null;
  /** Its hit points: what is left and the most it can have, both null for a token with none to count. */
  hpCurrent: number | null;
  hpMax: number | null;
};

/** A token to make from a character cast at the table: the sheet says the rest, and the seat says who moves it. */
export type NewCastToken = { characterId: string; x: number; y: number };

export type WantedToken = NewToken | NewCastToken;

export const isCastToken = (token: WantedToken): token is NewCastToken => 'characterId' in token;

export type PlaceBody = { boardId: string; version: number; token: WantedToken };

/** Several tokens for one board, to be placed all or none. */
export type PlaceManyBody = {
  boardId: string;
  version: number;
  tokens: WantedToken[];
  /** Tokens of the board that a cut is taking away: they do not count as in the way. */
  ignoring: string[];
};

const isSide = (value: unknown): value is TokenSide => TOKEN_SIDES.some((side) => side === value);
const isCategory = (value: unknown): value is SizeCategory =>
  SIZE_CATEGORIES.some((category) => category === value);

export type HitPointsChange = { hpCurrent: number | null; hpMax: number | null };

/** The hit points of a body as `{ current, max }`, or none as null; null again if it is neither. */
function readHitPoints(hp: unknown): HitPointsChange | null {
  if (isRecord(hp)) {
    return isTokenHp(hp.current, hp.max)
      ? { hpCurrent: hp.current as number, hpMax: hp.max as number }
      : null;
  }
  return hp === null ? { hpCurrent: null, hpMax: null } : null;
}

/**
 * Reads a token to place, or returns null. Every field is required but the owner, which only a token
 * of the party may have, the ambient script, which only a token of the ambient side may have and
 * which must be one of `scripts`, the slug of the creature it is made from, how hard it is to notice
 * (which a token of the party never has) and its hit points (`hp`, as `{ current, max }`); all five are none when left out. The size follows from the category, so
 * none is read. A token of the party is never hidden: players always see it. The label comes back
 * trimmed and the owner lowercase.
 */
function readNewToken(token: unknown, scripts: ReadonlySet<string>): NewToken | null {
  if (!isRecord(token)) return null;
  const {
    label,
    side,
    category,
    x,
    y,
    speedFeet,
    hidden,
    ownerId = null,
    ambientScript = null,
    monsterId = null,
    noticeDc = null,
    hp = null,
  } = token;
  const clean = typeof label === 'string' ? cleanTokenLabel(label) : null;
  if (clean === null || !isSide(side) || !isCategory(category)) return null;
  if (!isCoordinate(x) || !isCoordinate(y) || typeof hidden !== 'boolean') return null;
  if (
    !Number.isInteger(speedFeet) ||
    (speedFeet as number) < 0 ||
    (speedFeet as number) > MAX_SPEED_FEET
  ) {
    return null;
  }
  if (ownerId !== null && (!isUuid(ownerId) || side !== 'party')) return null;
  if (side === 'party' && hidden) return null;
  if (noticeDc !== null && (side === 'party' || !isDc(noticeDc))) return null;
  if (monsterId !== null && !isMonsterId(monsterId)) return null;
  const points = readHitPoints(hp);
  if (points === null) return null;
  const script = ambientScript as string | null;
  if (script !== null && (side !== 'ambient' || !scripts.has(script))) return null;
  return {
    label: clean,
    side,
    category,
    ambientScript: script,
    monsterId,
    x,
    y,
    speedFeet: speedFeet as number,
    hidden,
    noticeDc,
    ownerId: ownerId === null ? null : ownerId.toLowerCase(),
    ...points,
  };
}

/** Reads a token to make from a character, or returns null: only the character and the cell are read. */
function readCastToken(token: Record<string, unknown>): NewCastToken | null {
  const { characterId, x, y } = token;
  return isUuid(characterId) && isCoordinate(x) && isCoordinate(y)
    ? { characterId: characterId.toLowerCase(), x, y }
    : null;
}

const readWantedToken = (token: unknown, scripts: ReadonlySet<string>): WantedToken | null =>
  isRecord(token) && 'characterId' in token ? readCastToken(token) : readNewToken(token, scripts);

/** Reads the body of a place request, or returns null. The ids come back lowercase. */
export function parsePlaceBody(body: unknown, scripts: ReadonlySet<string>): PlaceBody | null {
  if (!isRecord(body) || !isUuid(body.boardId) || !isVersion(body.version)) return null;
  const token = readWantedToken(body.token, scripts);
  return token ? { boardId: body.boardId.toLowerCase(), version: body.version, token } : null;
}

/**
 * Reads the body of a place-many request, or returns null: from one token up to `MAX_PASTED_TOKENS`,
 * each as `parsePlaceBody` reads a token, and a single one that is not valid refuses them all.
 */
export function parsePlaceManyBody(
  body: unknown,
  scripts: ReadonlySet<string>,
): PlaceManyBody | null {
  if (!isRecord(body) || !isUuid(body.boardId) || !isVersion(body.version)) return null;
  const { tokens, ignoring = [] } = body;
  if (!Array.isArray(tokens) || tokens.length < 1 || tokens.length > MAX_PASTED_TOKENS) return null;
  if (!Array.isArray(ignoring) || ignoring.length > MAX_PASTED_TOKENS) return null;
  if (!ignoring.every(isUuid)) return null;
  const read = tokens.map((token) => readWantedToken(token, scripts));
  return read.every((token): token is WantedToken => token !== null)
    ? {
        boardId: body.boardId.toLowerCase(),
        version: body.version,
        tokens: read,
        ignoring: ignoring.map((id) => id.toLowerCase()),
      }
    : null;
}

export type AmbientBody = { boardId: string; version: number };

/** Reads the body of a request to set the townsfolk walking, or returns null. The id comes back lowercase. */
export function parseAmbientBody(body: unknown): AmbientBody | null {
  if (!isRecord(body) || !isUuid(body.boardId) || !isVersion(body.version)) return null;
  return { boardId: body.boardId.toLowerCase(), version: body.version };
}

export type RouteBody = {
  boardId: string;
  tokenId: string;
  /** The cells of the route, none (null or an empty list) to take it away, or undefined to read it. */
  route: Cell[] | null | undefined;
};

/**
 * Reads the body of a request about the route of a patrol, or returns null. With no `route` it asks for the
 * route; with a list of up to `MAX_ROUTE_POINTS` cells, or with `null`, it sets it. The ids come back lowercase.
 */
export function parseRouteBody(body: unknown): RouteBody | null {
  if (!isRecord(body) || !isUuid(body.boardId) || !isUuid(body.tokenId)) return null;
  const ids = { boardId: body.boardId.toLowerCase(), tokenId: body.tokenId.toLowerCase() };
  const { route } = body;
  if (route === undefined || route === null) return { ...ids, route };
  if (!Array.isArray(route) || route.length > MAX_ROUTE_POINTS) return null;
  const cells = route.map(readCell);
  return cells.every((cell): cell is Cell => cell !== null) ? { ...ids, route: cells } : null;
}

export type CopyBody = { boardId: string; tokenId: string; version: number; count: number };

/** Reads the body of a copy request, or returns null: from one copy up to `MAX_COPIES`. The ids come back lowercase. */
export function parseCopyBody(body: unknown): CopyBody | null {
  const target = parseRemoveBody(body);
  const { count } = (body ?? {}) as Record<string, unknown>;
  return target &&
    Number.isInteger(count) &&
    (count as number) >= 1 &&
    (count as number) <= MAX_COPIES
    ? { ...target, count: count as number }
    : null;
}

export type RemoveCopiesBody = { boardId: string; version: number; tokenId: string | null };

/** Reads the body of a request to take copies away, or returns null. Without a token it is every copy of the board. */
export function parseRemoveCopiesBody(body: unknown): RemoveCopiesBody | null {
  if (!isRecord(body) || !isUuid(body.boardId) || !isVersion(body.version)) return null;
  const { tokenId = null } = body;
  return tokenId === null || isUuid(tokenId)
    ? {
        boardId: body.boardId.toLowerCase(),
        version: body.version,
        tokenId: tokenId === null ? null : tokenId.toLowerCase(),
      }
    : null;
}

export type DisguiseBody = {
  boardId: string;
  tokenId: string;
  version: number;
  cover: TokenCover;
};

/** Reads the body of a disguise request, or returns null: a clean name, the side the group will see, a foe or a neutral, and the stock portrait it shows, if any. */
export function parseDisguiseBody(body: unknown): DisguiseBody | null {
  const target = parseRemoveBody(body);
  if (!target) return null;
  const { label, side, portrait = null } = body as Record<string, unknown>;
  const clean = typeof label === 'string' ? cleanTokenLabel(label) : null;
  return clean !== null &&
    COVER_SIDES.some((allowed) => allowed === side) &&
    (portrait === null || isCoverPortrait(portrait))
    ? { ...target, cover: { label: clean, side: side as TokenCover['side'], portrait } }
    : null;
}

export type ActivateBody = { boardId: string };

/** Reads the body of an activate request, or returns null. The id comes back lowercase. */
export function parseActivateBody(body: unknown): ActivateBody | null {
  return isRecord(body) && isUuid(body.boardId) ? { boardId: body.boardId.toLowerCase() } : null;
}

export type RemoveBody = { boardId: string; tokenId: string; version: number };

/** Reads the body of a remove request, or returns null. The ids come back lowercase. */
export function parseRemoveBody(body: unknown): RemoveBody | null {
  if (!isRecord(body)) return null;
  const { boardId, tokenId, version } = body;
  if (!isUuid(boardId) || !isUuid(tokenId) || !isVersion(version)) return null;
  return { boardId: boardId.toLowerCase(), tokenId: tokenId.toLowerCase(), version };
}

export type BarsBody = RemoveBody & { bars: TokenBars };

/** Reads the body of a request to set the bars of a token, or returns null: the three places, each a bar or nothing. */
export function parseBarsBody(body: unknown): BarsBody | null {
  const target = parseRemoveBody(body);
  if (!target) return null;
  const { bars } = body as Record<string, unknown>;
  return isTokenBars(bars) ? { ...target, bars } : null;
}

export type BorderBody = RemoveBody & { color: string | null };

/** Reads the body of a request to set the border colour of a token, or returns null: lowercase `#rrggbb`, or null for the colour of its side. */
export function parseBorderBody(body: unknown): BorderBody | null {
  const target = parseRemoveBody(body);
  if (!target) return null;
  const { color } = body as Record<string, unknown>;
  return color === null || isHexColor(color) ? { ...target, color } : null;
}

/** The difficulty to notice a token: a number, null for none, or `'stealth'` for the one its Stealth makes. */
export type NoticeDcBody = RemoveBody & { dc: number | 'stealth' | null };

/** Reads the body of a request to set how hard it is to notice a token, or returns null: a difficulty a zone may have, `'stealth'`, or null for none. */
export function parseNoticeDcBody(body: unknown): NoticeDcBody | null {
  const target = parseRemoveBody(body);
  if (!target) return null;
  const { dc } = body as Record<string, unknown>;
  return dc === null || dc === 'stealth' || isDc(dc) ? { ...target, dc } : null;
}

/** What to change of a token: what is left out stays as it is. */
export type PatchBody = RemoveBody & {
  hidden: boolean | undefined;
  side: TokenSide | undefined;
  label: string | undefined;
  /** A player of the campaign to give the token to, or null to take it from whoever has it. */
  ownerId: string | null | undefined;
  /** The hit points to set, or to take away with `{ hpCurrent: null, hpMax: null }`. */
  hp: HitPointsChange | undefined;
  /** The ids of the conditions it has from now on, with no repeats. */
  conditions: readonly string[] | undefined;
  /** Its level of exhaustion from now on. */
  exhaustion: number | undefined;
};

/**
 * Reads the body of a patch request, or returns null. At least one of `hidden`, `side`, `label`,
 * `ownerId`, `hp` (`{ current, max }`, or null to take the hit points away), `conditions` (ids, each once)
 * and `exhaustion` must be there, and only those are read: the position and the speed are not changed this way.
 */
export function parsePatchBody(body: unknown): PatchBody | null {
  const target = parseRemoveBody(body);
  if (!target) return null;
  const { hidden, side, label, ownerId, hp, conditions, exhaustion } = body as Record<
    string,
    unknown
  >;
  if (
    [hidden, side, label, ownerId, hp, conditions, exhaustion].every(
      (change) => change === undefined,
    )
  ) {
    return null;
  }
  if (hidden !== undefined && typeof hidden !== 'boolean') return null;
  if (side !== undefined && !isSide(side)) return null;
  if (label !== undefined && typeof label !== 'string') return null;
  const clean = label === undefined ? undefined : cleanTokenLabel(label);
  if (clean === null) return null;
  if (ownerId !== undefined && ownerId !== null && !isUuid(ownerId)) return null;
  const points = hp === undefined ? undefined : readHitPoints(hp);
  if (points === null) return null;
  if (conditions !== undefined && !(isConditionList(conditions) && isSet(conditions))) return null;
  if (exhaustion !== undefined && !isExhaustion(exhaustion)) return null;
  return {
    ...target,
    hp: points,
    conditions,
    exhaustion,
    hidden,
    side,
    label: clean,
    ownerId: typeof ownerId === 'string' ? ownerId.toLowerCase() : ownerId,
  };
}

function readFogCells(value: unknown): Cell[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_FOG_CELLS) return null;
  const cells: Cell[] = [];
  for (const pair of value) {
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    const [x, y] = pair;
    if (!isCoordinate(x) || !isCoordinate(y)) return null;
    cells.push({ x, y });
  }
  return cells;
}

/** Reads the body of a fog request, or returns null: the cells come as `[x, y]` pairs. */
export function parseFogBody(body: unknown): FogBody | null {
  if (!isRecord(body)) return null;
  const { boardId, version, cells, mode } = body;
  if (!isUuid(boardId) || !isVersion(version) || (mode !== 'cover' && mode !== 'reveal')) {
    return null;
  }
  const read = readFogCells(cells);
  return read ? { boardId: boardId.toLowerCase(), version, cells: read, mode } : null;
}

/** The most edges one request may change: a stroke of walls across a whole map is far fewer. */
export const MAX_EDGE_CHANGES = 200;

export type EdgesBody = { boardId: string; version: number; changes: EdgeChange[] };

const DOOR_STATES: readonly unknown[] = ['closed', 'open', 'locked'];
const isDoorState = (value: unknown): value is DoorState => DOOR_STATES.includes(value);

/** Reads what an edge is to become: a kind, and for a door or a secret door its state, which no other kind has. */
function readEdgeKind(kind: unknown, state: unknown): Edge | null {
  if (kind === 'door' || kind === 'secretDoor') return isDoorState(state) ? { kind, state } : null;
  if (state !== undefined) return null;
  return kind === 'none' || kind === 'wall' || kind === 'window' ? { kind } : null;
}

function readEdgeChange(value: unknown): EdgeChange | null {
  if (!isRecord(value)) return null;
  const edge = readEdge(value.edge);
  const to = readEdgeKind(value.kind, value.state);
  return edge && to ? { edge, to } : null;
}

/**
 * Reads the body of an edges request, or returns null: from one change up to `MAX_EDGE_CHANGES`,
 * each an edge address with a kind (`none`, `wall`, `window`, `door` or `secretDoor`) and, for the two
 * doors, a state; an edge named twice refuses the whole request, as does a single change that is not valid.
 */
export function parseEdgesBody(body: unknown): EdgesBody | null {
  if (!isRecord(body) || !isUuid(body.boardId) || !isVersion(body.version)) return null;
  const { edges } = body;
  if (!Array.isArray(edges) || edges.length < 1 || edges.length > MAX_EDGE_CHANGES) return null;
  const changes = edges.map(readEdgeChange);
  if (!changes.every((change): change is EdgeChange => change !== null)) return null;
  const named = new Set(changes.map(({ edge }) => `${edge.axis}:${edge.index}`));
  return named.size === changes.length
    ? { boardId: body.boardId.toLowerCase(), version: body.version, changes }
    : null;
}

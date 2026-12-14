import type { BoardToken } from '../../domain/board/BoardToken';
import type { DoorAction } from '../../domain/board/doors';
import type { Cell, EdgeAddress } from '../../domain/board/edges';
import type { FogMemory } from '../../domain/board/fog/FogMemory';
import type { GridMap } from '../../domain/board/GridMap';
import type { MoveReason } from '../../domain/board/MoveError';

export type BoardError =
  | 'invalid_request'
  | 'board_not_found'
  | 'campaign_not_found'
  | 'map_not_found'
  | 'too_many_boards'
  | 'too_many_tokens'
  | 'token_not_found'
  | 'not_your_token'
  | 'player_not_found'
  | 'stale_version'
  | 'move_blocked'
  | 'too_far_from_door'
  | 'not_a_door'
  | 'door_locked'
  | 'network'
  | 'unknown';

/** A refused move says which rule it broke and at which step of the path, so the screen can mark it. */
export type BoardFailure =
  | { ok: false; error: BoardError }
  | { ok: false; error: 'move_refused'; reason: MoveReason; step: number };

export type BoardResult<T> = { ok: true; value: T } | BoardFailure;

export type MoveRequest = {
  boardId: string;
  tokenId: string;
  /** The cells to walk, next to the token's own first; the server checks every one. */
  path: readonly Cell[];
  /** The version of the board the screen is showing. */
  version: number;
};

/** The new version, what the move cost in feet, and the tokens the person may see. */
export type MoveAnswer = { version: number; cost: number; tokens: BoardToken[] };

export type DoorRequest = { boardId: string; edge: EdgeAddress; action: DoorAction };

export type DoorAnswer = { version: number; edge: EdgeAddress; state: 'open' | 'closed' };

/**
 * `viewer` is `'party'` for the view of the whole party, `'gm'` for the whole board as only the game
 * master may see it, or the id of one player of the campaign.
 */
export type ViewRequest = { boardId: string; viewer: 'party' | 'gm' | string };

/**
 * What the server sends that viewer of a board: the map as players hold it, what the party remembers
 * of it and the tokens a player is shown, with the version of the board they belong to.
 */
export type ViewAnswer = {
  version: number;
  viewer: string;
  map: GridMap;
  fog: FogMemory;
  tokens: BoardToken[];
};

/** A board of the game master's own library of maps, made for a campaign: the map is copied, so the library keeps its own. */
export type CreateBoardRequest = { campaignId: string; mapId: string; name: string };

export type CreatedBoard = { boardId: string; version: number };

/** What the table lists of a board before opening it. */
export type BoardSummary = { id: string; name: string; version: number; createdAt: string };

/**
 * Moves happen on the server, never here: the screen shows the walk, sends it, and goes back to what
 * the server says if it refuses or if there is no connection. Nothing is applied beforehand.
 */
export type BoardGateway = {
  move(request: MoveRequest): Promise<BoardResult<MoveAnswer>>;
  door(request: DoorRequest): Promise<BoardResult<DoorAnswer>>;
  /** The game master asks as the party, as a player or as `'gm'`; a player only as the party. Anyone else is told the board is not there. Changes nothing. */
  viewAs(request: ViewRequest): Promise<BoardResult<ViewAnswer>>;
  /** Only for the game master of the campaign, from a map of their own. The new board has the tokens of the map, none of them owned by anyone, with what the party sees from them. */
  create(request: CreateBoardRequest): Promise<BoardResult<CreatedBoard>>;
  /** The boards of a campaign the person belongs to, oldest first. */
  listBoards(campaignId: string): Promise<BoardResult<BoardSummary[]>>;
};

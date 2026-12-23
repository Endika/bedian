import type { BoardToken } from '../../../domain/board/BoardToken';
import type { DoorAction } from '../../../domain/board/doors';
import type { Cell, EdgeAddress } from '../../../domain/board/edges';
import type { FogMemory } from '../../../domain/board/fog/FogMemory';
import type { DoorState, GridMap } from '../../../domain/board/GridMap';
import type { BoardResult } from './results';

export type MoveRequest = {
  boardId: string;
  tokenId: string;
  /** The cells to walk, next to the token's own first; the server checks every one. */
  path: readonly Cell[];
  /** The version of the board the screen is showing. */
  version: number;
  /** The game master puts the token on the last cell of the path, whatever lies between; the server refuses anyone else. */
  free?: boolean;
};

/** The new version, what the move cost in feet, and the tokens the person may see. */
export type MoveAnswer = { version: number; cost: number; tokens: BoardToken[] };

/** A character looks on purpose for what the map hides; asking again with the same key repeats that search and nothing else. */
export type SearchRequest = { boardId: string; tokenId: string; requestKey: string };

/** The new version of the board, the roll as the record has it, and whether the character found something it had not: nothing says what, or how hard it was. */
export type SearchAnswer = {
  version: number;
  total: number;
  natural: number;
  found: boolean;
  replayed?: boolean;
};

export type DoorRequest = { boardId: string; edge: EdgeAddress; action: DoorAction };

export type DoorAnswer = { version: number; edge: EdgeAddress; state: DoorState };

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
  /** The ids of the tokens whose sight counts for the party: no copy is one, so the fog is the server's. */
  viewers: string[];
};

/** What anyone at the table does with the board, each as their role allows. */
export type BoardPlay = {
  move(request: MoveRequest): Promise<BoardResult<MoveAnswer>>;
  door(request: DoorRequest): Promise<BoardResult<DoorAnswer>>;
  /** Searches with a character of the board; in a combat it takes the action of the turn. */
  search(request: SearchRequest): Promise<BoardResult<SearchAnswer>>;
  /** The game master asks as the party, as a player or as `'gm'`; a player only as the party. Anyone else is told the board is not there. Changes nothing. */
  viewAs(request: ViewRequest): Promise<BoardResult<ViewAnswer>>;
};

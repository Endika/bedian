import type { BoardToken } from '../../../domain/board/BoardToken';
import type { DoorAction } from '../../../domain/board/doors';
import type { Cell, EdgeAddress } from '../../../domain/board/edges';
import type { FogMemory } from '../../../domain/board/fog/FogMemory';
import type { DoorState, GridMap } from '../../../domain/board/GridMap';
import type { BoardResult } from './results';

export type MoveRequest = {
  boardId: string;
  tokenId: string;
  path: readonly Cell[];
  version: number;
  /** Ignores what lies between; the server refuses anyone but the game master. */
  free?: boolean;
};

/** `cost` in feet; only the tokens the person may see. */
export type MoveAnswer = { version: number; cost: number; tokens: BoardToken[] };

/** The same `requestKey` repeats that search and nothing else. */
export type SearchRequest = { boardId: string; tokenId: string; requestKey: string };

/** Nothing says what was found, or how hard it was. */
export type SearchAnswer = {
  version: number;
  total: number;
  natural: number;
  found: boolean;
  replayed?: boolean;
};

export type DoorRequest = { boardId: string; edge: EdgeAddress; action: DoorAction };

export type DoorAnswer = { version: number; edge: EdgeAddress; state: DoorState };

/** `'party'`, `'gm'` (game master only) or a player's id. */
export type ViewRequest = { boardId: string; viewer: 'party' | 'gm' | string };

/** The map as players hold it, and only the tokens a player is shown. */
export type ViewAnswer = {
  version: number;
  viewer: string;
  map: GridMap;
  fog: FogMemory;
  tokens: BoardToken[];
  /** Tokens whose sight counts for the party; never a copy, so the fog is the server's. */
  viewers: string[];
};

export type BoardPlay = {
  move(request: MoveRequest): Promise<BoardResult<MoveAnswer>>;
  door(request: DoorRequest): Promise<BoardResult<DoorAnswer>>;
  /** In a combat it takes the turn's action. */
  search(request: SearchRequest): Promise<BoardResult<SearchAnswer>>;
  /** A player may only ask as the party; others are told the board is not there. */
  viewAs(request: ViewRequest): Promise<BoardResult<ViewAnswer>>;
};

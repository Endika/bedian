// Generated from src/server/board/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import type { BoardRole } from './playerView.ts';

/**
 * A board as the server reads it. `map` is the whole map, real secret doors and zones included, and
 * holds no tokens: the live ones are `tokens`.
 */
export type LoadedBoard = {
  id: string;
  campaignId: string;
  /** The rule profile of the campaign, which decides how movement is priced. */
  profileId: string;
  version: number;
  map: GridMap;
  tokens: BoardToken[];
};

/** `stale` is a version other than the board's; `not_found` a board or token that is not there. */
export type WriteFailure = 'stale' | 'not_found' | 'unavailable';

export type WriteResult = { ok: true; version: number } | { ok: false; error: WriteFailure };

export type BoardStore = {
  load(boardId: string): Promise<LoadedBoard | null>;
  /** Puts a token on a cell, only if the board is still at `version`; answers the new version. */
  moveToken(boardId: string, tokenId: string, to: Cell, version: number): Promise<WriteResult>;
  /** Replaces the whole map and what players are shown of it, only if the board is still at `version`. */
  saveMap(boardId: string, whole: GridMap, shown: GridMap, version: number): Promise<WriteResult>;
};

export type CampaignRoles = {
  /** The role of a person in a campaign, or null if they are not in it. */
  roleOf(campaignId: string, userId: string): Promise<BoardRole | null>;
};

import type { BoardResult } from './results';
/** The map is copied: the library keeps its own. */
export type CreateBoardRequest = { campaignId: string; mapId: string; name: string };

/** `reused` is the board the campaign already had of that map, as it was left. */
export type CreatedBoard = { boardId: string; version: number; reused?: boolean };

export type BoardSummary = {
  id: string;
  name: string;
  version: number;
  createdAt: string;
  sourceMapId?: string | null;
  backgroundAssetId?: string | null;
  active: boolean;
};

export type DeletedBoard = Pick<BoardSummary, 'id' | 'backgroundAssetId'>;

export type ActivatedBoard = { boardId: string };

export type TransferredGroup = {
  fromBoardId: string;
  moved: number;
  /** 0 when the function does not say. */
  elsewhere: number;
  version: number;
};

export type GatheredParty = { placed: number; version: number };

export type WentToMap = { boardId: string; created: boolean };

export type CampaignBoards = {
  /** Game master only, from their own map, one board for each. The tokens have no owner; the party sees from them. */
  create(request: CreateBoardRequest): Promise<BoardResult<CreatedBoard>>;
  /** Game master only, from their own map; the board is made if there is none. */
  goToMap(campaignId: string, mapId: string): Promise<BoardResult<WentToMap>>;
  /**
   * Game master only, around the board's centre, in one step, tokens with all they carry. The
   * server checks `fromBoardId`; without it: the board with real party tokens touched last.
   */
  transfer(
    boardId: string,
    version: number,
    fromBoardId?: string,
    companionIds?: readonly string[],
  ): Promise<BoardResult<TransferredGroup>>;
  /** Game master only. Characters with no token on any board, around the centre, all or none. */
  gather(boardId: string, version: number): Promise<BoardResult<GatheredParty>>;
  /** Game master only. No board changes. */
  activate(boardId: string): Promise<BoardResult<ActivatedBoard>>;
  /**
   * Game master only. Chat, characters and the source map stay; a table playing on it has no active
   * board.
   */
  deleteBoard(board: DeletedBoard): Promise<BoardResult<null>>;
  /** Oldest first; a player is shown only the active one. */
  listBoards(campaignId: string): Promise<BoardResult<BoardSummary[]>>;
};

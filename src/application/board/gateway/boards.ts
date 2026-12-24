import type { BoardResult } from './results';
/** A board of the game master's own library of maps, made for a campaign: the map is copied, so the library keeps its own. */
export type CreateBoardRequest = { campaignId: string; mapId: string; name: string };

export type CreatedBoard = { boardId: string; version: number };

/** What the table lists of a board before opening it; `active` is the board the campaign plays on. */
export type BoardSummary = {
  id: string;
  name: string;
  version: number;
  createdAt: string;
  /** The map of the game master's library the board was copied from; null for a board that was not. */
  sourceMapId?: string | null;
  /** The stored file of the background of the board's map, or null when it has none. */
  backgroundAssetId?: string | null;
  active: boolean;
};

/** The board the campaign plays on is now this one. */
export type ActivatedBoard = { boardId: string };

/** The party was taken from `fromBoardId`: how many tokens went, and the new version of the board they went to. */
export type TransferredGroup = {
  fromBoardId: string;
  moved: number;
  /** How many other boards still hold some of the party; 0 when the function does not say. */
  elsewhere: number;
  version: number;
};

/** The characters of the table that were on no board are on this one now: how many, and the new version of the board. */
export type GatheredParty = { placed: number; version: number };

/** The board the table is on now, and whether the trip made it from the map (false when it was already there). */
export type WentToMap = { boardId: string; created: boolean };

/** The boards of a campaign and who is taken to each. */
export type CampaignBoards = {
  /** Only for the game master of the campaign, from a map of their own. The new board has the tokens of the map, none of them owned by anyone, with what the party sees from them. */
  create(request: CreateBoardRequest): Promise<BoardResult<CreatedBoard>>;
  /** Only for the game master of the campaign, from a map of their own library: the table goes to the board of the campaign made from that map, which is made first if there is none, and the group is shown it from the next time the table asks. */
  goToMap(campaignId: string, mapId: string): Promise<BoardResult<WentToMap>>;
  /** Only for the game master. Takes the tokens of the party from the board the group is on (`fromBoardId`, checked by the server, else the board of the campaign that holds real party tokens and was touched last) to this one, around its centre, in one step: their light, size, cover, owner, character, hidden flag and copies go with them. */
  transfer(
    boardId: string,
    version: number,
    fromBoardId?: string,
    /** The tokens of the people of the story who go along. */
    companionIds?: readonly string[],
  ): Promise<BoardResult<TransferredGroup>>;
  /** Only for the game master. Puts on this board, around its centre and all or none, the characters cast at the table that have no token on any board of the campaign. */
  gather(boardId: string, version: number): Promise<BoardResult<GatheredParty>>;
  /** Only for the game master. The group is shown this board from the next time the table asks; no board changes. */
  activate(boardId: string): Promise<BoardResult<ActivatedBoard>>;
  /** Only for the game master. The board goes with its tokens, fog, secrets and the combat on it; the chat, the characters and the map it was copied from stay. If the group played on it, the table is left with no active board. */
  deleteBoard(boardId: string): Promise<BoardResult<null>>;
  /** The boards of a campaign the person is shown, oldest first: a player is shown only the active one. */
  listBoards(campaignId: string): Promise<BoardResult<BoardSummary[]>>;
};
